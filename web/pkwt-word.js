// Mengisi file templat Word milik perusahaan: kop, paraf, huruf, dan penomorannya tetap; hanya isiannya diganti.
// Templat disimpan di database (khusus admin), tidak ada di repo.
const JENIS_WORD = [
  ["ANGGOTA", "Anggota Satpam", /ANGGOTA/i], ["CHIEF", "Chief Satpam", /CHIEF/i], ["DANRU", "Danru Satpam", /DANRU|KOMANDAN/i],
  ["CS", "Cleaning Service", /\bCS\b|CLEANING|KEBERSIHAN/i], ["PENGEMUDI", "Pengemudi", /PENGEMUDI|DRIVER/i],
  ["ADMIN", "Pramubakti / Admin", /PRAMU|ADMIN/i], ["PRODUKSI", "Produksi", /PRODUKSI/i],
];
// Kunci aturan (bagian|jabatan) -> templat Word. null = belum ada templatnya.
const jenisWord = k => /\|CHIEF$/.test(k) ? "CHIEF" : /KOMANDAN REGU$|^PENGAWAS/.test(k) ? "DANRU"
  : /^KEAMANAN/.test(k) ? "ANGGOTA" : /^KEBERSIHAN/.test(k) ? "CS" : /^PENGEMUDI/.test(k) ? "PENGEMUDI"
  : /^PRAMUBAKTI/.test(k) ? "ADMIN" : k === "PRODUKSI" ? "PRODUKSI" : null;

async function bukaZip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), dek = new TextDecoder();
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Bukan file .docx yang valid.");
  let p = v.getUint32(e + 16, true);
  const hasil = [];
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const metode = v.getUint16(p + 10, true), ukuran = v.getUint32(p + 20, true);
    const lp = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lk = v.getUint16(p + 32, true);
    const awal = v.getUint32(p + 42, true), nama = dek.decode(u.subarray(p + 46, p + 46 + lp));
    p += 46 + lp + le + lk;
    const mulai = awal + 30 + v.getUint16(awal + 26, true) + v.getUint16(awal + 28, true);
    let data = u.slice(mulai, mulai + ukuran);
    if (metode === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    hasil.push({ nama, data });
  }
  return hasil;
}

const NSW = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const elemen = (el, nama) => [...el.children].filter(c => c.namespaceURI === NSW && c.localName === nama);
// Run milik paragraf itu sendiri (kotak teks seperti PARAF punya paragraf sendiri dan tidak ikut).
const runMilik = p => [...p.children].flatMap(c => c.localName === "r" ? [c] : ["hyperlink", "ins", "smartTag"].includes(c.localName) ? elemen(c, "r") : []);
const potongan = p => runMilik(p).flatMap(r => [...r.children].filter(c => c.namespaceURI === NSW && ["t", "tab"].includes(c.localName)));
const teksP = p => potongan(p).map(c => c.localName === "tab" ? "\t" : c.textContent).join("");

// Mengganti bagian teks yang cocok, walau terpecah di beberapa run; format run pertama dipakai.
function gantiTeks(p, pola, baru) {
  const teks = teksP(p), global = new RegExp(pola.source, pola.flags.includes("g") ? pola.flags : pola.flags + "g");
  const cocok = [...teks.matchAll(global)].filter(m => m[0]);
  for (const m of cocok.reverse()) {
    const a = m.index, b = a + m[0].length;
    let pos = 0, sisip = false;
    for (const el of potongan(p)) {
      const isi = el.localName === "tab" ? "\t" : el.textContent, awal = pos, akhir = pos + isi.length;
      pos = akhir;
      if (akhir <= a || awal >= b) continue;
      if (el.localName === "tab") { el.remove(); continue; }
      el.textContent = isi.slice(0, Math.max(0, a - awal)) + (sisip ? "" : baru) + (b < akhir ? isi.slice(b - awal) : "");
      el.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
      sisip = true;
    }
  }
  return cocok.length > 0;
}

// Paragraf baru meniru contoh (nomor, inden, huruf); tingkat 1 untuk butir a, b, c.
function tiru(contoh, teks, tingkat) {
  const doc = contoh.ownerDocument, p = doc.createElementNS(NSW, "w:p");
  const ppr = elemen(contoh, "pPr")[0];
  if (ppr) {
    const salin = p.appendChild(ppr.cloneNode(true));
    elemen(salin, "sectPr").forEach(x => x.remove());
    const num = elemen(salin, "numPr")[0], lvl = num && elemen(num, "ilvl")[0];
    if (lvl && tingkat) lvl.setAttributeNS(NSW, "w:val", String(Number(lvl.getAttributeNS(NSW, "val")) + tingkat));
  }
  const rpr = runMilik(contoh).filter(r => elemen(r, "t").length).map(r => elemen(r, "rPr")[0])[0];
  String(teks).split("**").forEach((s, i) => {
    if (!s) return;
    const r = p.appendChild(doc.createElementNS(NSW, "w:r"));
    const gaya = rpr ? rpr.cloneNode(true) : doc.createElementNS(NSW, "w:rPr");
    elemen(gaya, "b").concat(elemen(gaya, "bCs")).forEach(x => x.remove());
    if (i % 2) gaya.appendChild(doc.createElementNS(NSW, "w:b"));
    r.appendChild(gaya);
    const t = r.appendChild(doc.createElementNS(NSW, "w:t"));
    t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
    t.textContent = s;
  });
  return p;
}

// Menghapus paragraf tanpa membuang kotak paraf atau pemisah bagian yang menempel padanya.
function buang(el, pindahKe) {
  if (el.localName === "p") {
    for (const r of runMilik(el)) if (!elemen(r, "t").length && r.querySelector("*:not(rPr):not(rPr *)")) pindahKe.appendChild(r);
    const ppr = elemen(el, "pPr")[0];
    if (ppr && elemen(ppr, "sectPr").length) { runMilik(el).forEach(r => r.remove()); return; }
  }
  el.remove();
}

const judulPasal = t => /^\s*PASAL\s*\d+/i.test(t);

// atur: hasil susunPkwt; n: data karyawan dan surat.
async function isiTemplatWord(bytes, atur, n) {
  const zip = await bukaZip(bytes.buffer), berkas = zip.find(z => z.nama === "word/document.xml");
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(berkas.data), "application/xml");
  const body = doc.getElementsByTagNameNS(NSW, "body")[0];
  const semua = () => [...body.getElementsByTagNameNS(NSW, "p")].filter(p => {
    for (let e = p.parentElement; e && e !== body; e = e.parentElement) if (e.localName === "txbxContent") return false;
    return true;
  });
  const polos = p => teksP(p).replace(/\s+/g, " ").trim();
  const polosEl = el => el.localName === "p" ? polos(el) : ""; // tanpa teks kotak paraf
  const ganti = (pola, baru, saring) => semua().forEach(p => { if (!saring || saring.test(polos(p))) gantiTeks(p, pola, baru); });

  // Nama dan jabatan yang sudah tertulis di file (contoh produksi) ikut diganti di tanda tangan.
  const namaLama = (semua().map(polos).map(t => /^Nama\s*:\s*([^….]{3,})$/.exec(t)).find(Boolean) || [])[1];
  const sepakat = semua().find(p => /sebagai .+ di .+dengan ketentuan/i.test(polos(p)) || /telah sama-sama sepakat/i.test(polos(p)));
  const klienFile = sepakat && (/\sdi\s+(.+?)\s*(?:,|\sJl\.)/i.exec(teksP(sepakat)) || [])[1];
  const klienBaru = atur.klien + (atur.alamat_klien?.trim() ? ", " + atur.alamat_klien.trim() : "");

  for (const p of semua()) {
    const t = polos(p);
    if (/^No\b.*RAYMP/i.test(t)) gantiTeks(p, /No.*$/i, `No. ${n.nomor}`);
    gantiTeks(p, /(?<=Pada\s+Hari\s+ini\s*).*?(?=\s*telah dibuat)/i, ` ${n.hari}, Tanggal ${n.tanggal} Bulan ${n.bulan} Tahun ${n.tahun}`);
    gantiTeks(p, /(?<=dibuat di .+? pada hari\s+).*?(?=\s+oleh dan antara)/i, `${n.hari} tanggal ${n.tanggalSurat}`);
    gantiTeks(p, /(?<=^\s*Nama\s*:\s*)\S.*$/, n.nama);
    gantiTeks(p, /(?<=^\s*No\.?\s*KTP\s*:\s*)\S.*$/i, n.nik);
    gantiTeks(p, /(?<=^\s*Tempat\s*\/\s*Tgl\.?\s*lahir\s*:\s*)\S.*$/i, `${n.tempatLahir}, ${n.tanggalLahir}`);
    // Baris jabatan berisi pilihan bercentang (SEKPRI/SEKWAN/PKD): kotaknya dibuang, diganti isian karyawan.
    if (gantiTeks(p, /(?<=^\s*Jabatan\s*:\s*)\S.*$/, n.jabatanData)) p.querySelectorAll("sym").forEach(x => x.remove());
    if (/^Alamat\s*:/i.test(t)) {
      gantiTeks(p, /(?<=^\s*Alamat\s*:\s*)\S.*$/, n.alamat);
      const lanjut = p.nextElementSibling;
      if (lanjut && /^:\s*[….]*$/.test(polos(lanjut))) gantiTeks(lanjut, /:.*$/, "");
    }
  }
  if (sepakat) gantiTeks(sepakat, /(?<=sebagai .+? di\s+).+?(?=,?\s*dengan ketentuan)/i, klienBaru);
  // Nama klien lain yang masih tertinggal di dalam templat.
  const lama = [/PT\.?\s*SUMBER\s+MASANDA\s+JAYA(\s+(Kabupaten\s+)?B\.?re[sb]+es)?/i, /PT\.?\s*UNZA\s+VITALIS(\s+Salatiga)?/i,
    /KECAMATAN\s+JATIBARANG\s+KABUPATEN\s+BREBES/i, /BKK\s+KELAS\s+1\s+SEMARANG/i, /DPU\s+KOTA\s+SEMARANG/i, /PT\.?\s*S2dio\s+Industries(\s+Kota\s+Semarang)?/i];
  if (klienFile && klienFile.length > 4) lama.push(new RegExp(lolos(klienFile.trim()), "i"));
  for (const pola of lama) for (const p of semua()) if (p !== sepakat) gantiTeks(p, pola, atur.klien);

  ganti(/berlaku\s+\d+\s*\([^)]*\)\s*(Tahun|Bulan)\s*/i, "berlaku ");
  ganti(/(?<=terhitung mulai tanggal\s*).+?(?=\s*\.?\s*$)/i, ` ${n.mulai} sampai tanggal ${n.selesai}`);
  if (atur.evaluasi_bulan) ganti(/setiap\s*\d+(\s*\([^)]*\))?\s*bulan(\s*sekali)?/i, `setiap ${atur.evaluasi_bulan} bulan sekali`, /dievaluasi/i);
  if (atur.kompensasi === "ya") { ganti(/(?<=pesangon), kompensasi(?=,)/i, ""); ganti(/atau kompensasi /i, ""); }

  // Isi sebuah pasal: semua elemen di antara judulnya dan judul pasal berikutnya.
  const isiPasal = judul => {
    const anak = [...body.children];
    let i = anak.findIndex((el, k) => el.localName === "p" && judul.test(polos(el)) && anak.slice(Math.max(0, k - 2), k + 1).some(x => judulPasal(polosEl(x))));
    if (i < 0) return [];
    const hasil = [];
    for (i++; i < anak.length && anak[i].localName !== "sectPr" && !(anak[i].localName === "p" && judulPasal(polos(anak[i]))); i++) hasil.push(anak[i]);
    return hasil;
  };
  const butirAsli = el => el.localName === "p" && polos(el);

  // Pengupahan: seluruh butir diganti sesuai isian.
  const upah = isiPasal(/PENGUPAHAN|UPAH/i).filter(butirAsli);
  const pengantar = upah.findIndex(p => /diberi(kan)?\s+Upah/i.test(polos(p)));
  const butirUpah = upah.slice(pengantar + 1);
  if (butirUpah.length) {
    const baris = [`Gaji pokok sebesar ${atur.gaji}.`, ...atur.tunjangan.split("\n").map(b => b.replace(/^\s*-\s*/, ""))].filter(Boolean);
    const baru = baris.map(b => tiru(butirUpah[0], b));
    baru.forEach(p => body.insertBefore(p, butirUpah[0]));
    butirUpah.forEach(p => buang(p, baru[0]));
  }

  // Waktu kerja: hari dan jam diganti, aturan kedisiplinan dari templat dipertahankan.
  const jam = String(atur.jam_shift ?? "").split("\n").map(b => b.trim()).filter(Boolean);
  const hari = HARI_KERJA[atur.hari_kerja];
  if (hari || jam.length) {
    const isi = isiPasal(/WAKTU KERJA|JAM KERJA/i);
    const lamaJam = isi.filter(el => el.localName === "tbl" || /^(Hari kerja|Total jam|Pembagian jam|Waktu kerja pihak|Hari\s+(Senin|Sabtu|Minggu)|Pihak KEDUA bertugas pada lokasi|Jam istirahat mengikuti)/i.test(polos(el)));
    const contoh = isi.find(el => butirAsli(el) && elemen(el, "pPr")[0] && elemen(elemen(el, "pPr")[0], "numPr").length) || isi.find(butirAsli);
    if (contoh) {
      const baru = [
        hari && tiru(contoh, `Hari kerja efektif ${hari} sesuai jadwal yang telah ditentukan.`),
        ...(jam.length ? [tiru(contoh, "Pembagian jam kerja:"), ...jam.map(b => tiru(contoh, b, 1))] : []),
      ].filter(Boolean);
      const acuan = isi.find(butirAsli) || contoh;
      baru.forEach(p => body.insertBefore(p, acuan));
      lamaJam.forEach(el => buang(el, baru[0]));
    }
  }

  // Rujukan nomor pasal mengikuti judul yang ada di file.
  const nomorPasal = judul => {
    const anak = [...body.children], i = anak.findIndex((el, k) => el.localName === "p" && judul.test(polos(el)) && anak.slice(Math.max(0, k - 2), k + 1).some(x => judulPasal(polosEl(x))));
    for (let k = i; k >= 0 && k > i - 3; k--) { const m = /PASAL\s*(\d+)/i.exec(polosEl(anak[k])); if (m) return m[1]; }
  };
  const phk = nomorPasal(/PEMUTUSAN HUBUNGAN|PHK/i), seragam = nomorPasal(/PAKAIAN DINAS|SERAGAM/i);
  if (phk) ganti(/(?<=pada\s+)Pasal\s*4/i, `Pasal ${phk}`, /SP III|Peringatan III/i);
  if (seragam) ganti(/Pasal\s*\d+(?=\s*\))/i, `Pasal ${seragam}`, /pakaian/i);
  else ganti(/\s*\(\s*Pasal\s*\d+\s*\)/i, "", /pakaian/i);

  // Penutup surat dan tanda tangan.
  ganti(/(?<=Ditandatangani di\s*:\s*)\S.*$/i, atur.tempat_ttd);
  ganti(/(?<=Pada tanggal\s*:\s*)\S.*$/i, n.tanggalSurat);
  ganti(/(Pada tanggal\s*:)\s*$/i, `Pada tanggal : ${n.tanggalSurat}`);
  if (namaLama) ganti(new RegExp(lolos(namaLama.trim()), "i"), n.nama);
  const ttd = semua().findIndex(p => /Ditandatangani di/i.test(polos(p)));
  if (ttd >= 0) for (const p of semua().slice(ttd)) {
    if (/Brawarso/i.test(polos(p))) gantiTeks(p, /(\.{4,}|…{2,})[.…]*/, n.nama);
    gantiTeks(p, /(?<=Manager HRD\s+)\S.*$/, atur.jabatan);
  }
  // Blok Mengetahui Dinas Ketenagakerjaan mengikuti tempat tanda tangan.
  ganti(/(Kota|Kabupaten)\s+(?!.*Ketenagakerjaan).+?(?=\s+Provinsi)/i, atur.tempat_ttd, /Provinsi Jawa/i);
  // Penutup dan tanda tangan tidak boleh terpisah halaman.
  const anak = [...body.children], demikian = anak.findIndex(el => /^\s*Demikian/i.test(el.textContent));
  if (demikian >= 0) for (const el of anak.slice(demikian, -1)) {
    for (const p of el.localName === "p" ? [el] : el.getElementsByTagNameNS(NSW, "p")) {
      const ppr = elemen(p, "pPr")[0] || p.insertBefore(doc.createElementNS(NSW, "w:pPr"), p.firstChild);
      if (!elemen(ppr, "keepNext").length) ppr.insertBefore(doc.createElementNS(NSW, "w:keepNext"), elemen(ppr, "pStyle")[0]?.nextSibling || ppr.firstChild);
    }
  }

  berkas.data = new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
  return buatZip(zip);
}
