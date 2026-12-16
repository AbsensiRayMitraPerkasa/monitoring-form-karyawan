// Membaca file PKWT (.docx) di browser dan memecahnya per pasal, lalu membandingkannya dengan templat.
// File tidak dikirim ke mana pun; hanya teks pasal yang masuk ke form dan baru tersimpan setelah Simpan.
const PKWT_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

async function bacaZip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf);
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Bukan file .docx yang valid.");
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const hasil = {}, dek = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const metode = v.getUint16(p + 10, true), ukuran = v.getUint32(p + 20, true);
    const lp = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lk = v.getUint16(p + 32, true);
    const awal = v.getUint32(p + 42, true), nama = dek.decode(u.subarray(p + 46, p + 46 + lp));
    p += 46 + lp + le + lk;
    if (nama !== "word/document.xml") continue;
    const dl = v.getUint16(awal + 26, true), de = v.getUint16(awal + 28, true);
    const data = u.subarray(awal + 30 + dl + de, awal + 30 + dl + de + ukuran);
    if (metode === 0) return dek.decode(data);
    const aliran = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return dek.decode(await new Response(aliran).arrayBuffer());
  }
  throw new Error("Isi dokumen Word tidak ditemukan.");
}

const anak = (el, nama) => [...el.children].filter(c => c.localName === nama && c.namespaceURI === PKWT_W);
const cari = (el, nama) => [...el.getElementsByTagNameNS(PKWT_W, nama)];

// Satu paragraf menjadi {teks (dengan **tebal**), tingkat butir (-1 = bukan butir otomatis)}.
function bacaParagraf(p) {
  const bagian = [];
  for (const r of cari(p, "r")) {
    let t = "";
    for (const c of r.children) {
      if (c.localName === "t") t += c.textContent;
      else if (c.localName === "tab" || c.localName === "br") t += " ";
    }
    if (!t) continue;
    const rpr = anak(r, "rPr")[0], b = rpr && anak(rpr, "b")[0];
    const tebal = Boolean(b) && !["0", "false"].includes(b.getAttributeNS(PKWT_W, "val") || "");
    const akhir = bagian[bagian.length - 1];
    if (akhir && akhir.tebal === tebal) akhir.t += t; else bagian.push({ t, tebal });
  }
  const teks = bagian.map(x => x.tebal && x.t.trim() ? x.t.replace(/^(\s*)(.*?)(\s*)$/, "$1**$2**$3") : x.t).join("").replace(/\s+/g, " ").trim();
  const ppr = anak(p, "pPr")[0], num = ppr && anak(ppr, "numPr")[0];
  const il = num && anak(num, "ilvl")[0];
  return { teks, tingkat: num ? Number(il ? il.getAttributeNS(PKWT_W, "val") : 0) : -1 };
}

// Dokumen menjadi baris-baris bertanda butir ("- ", "  - ", "| a | b |") seperti di kolom aturan.
function bacaBaris(xml) {
  const dok = new DOMParser().parseFromString(xml, "application/xml");
  const badan = dok.getElementsByTagNameNS(PKWT_W, "body")[0];
  if (!badan) throw new Error("Isi dokumen Word tidak terbaca.");
  const baris = [];
  for (const el of badan.children) {
    if (el.localName === "p") {
      let { teks, tingkat } = bacaParagraf(el);
      if (!teks) continue;
      const plain = teks.replace(/\*\*/g, "");
      if (tingkat < 0) {
        if (/^\(?\d+[.)]\s+\S/.test(plain)) { tingkat = 0; teks = teks.replace(/^(\*\*)?\(?\d+[.)]\s+/, "$1"); }
        else if (/^\(?[a-z][.)]\s+\S/.test(plain)) { tingkat = 1; teks = teks.replace(/^(\*\*)?\(?[a-z][.)]\s+/, "$1"); }
      }
      baris.push({ teks: (tingkat < 0 ? "" : tingkat === 0 ? "- " : "  - ") + teks, butir: tingkat >= 0 });
    } else if (el.localName === "tbl") {
      for (const tr of cari(el, "tr")) {
        const sel = anak(tr, "tc").map(tc => cari(tc, "p").map(p => bacaParagraf(p).teks).filter(Boolean).join(" "));
        if (sel.some(Boolean)) baris.push({ teks: "| " + sel.join(" | ") + " |", butir: false });
      }
    }
  }
  return baris;
}

// Judul pasal -> kunci kolom aturan.
const KUNCI_JUDUL = [[/KETENTUAN UMUM/, "umum"], [/PENUGASAN|PENEMPATAN/, "penugasan"], [/RUANG LINGKUP|TUGAS/, "ruang_lingkup"],
  [/JANGKA|MASA KONTRAK|WAKTU PERJANJIAN/, "jangka"], [/TATA TERTIB|DISIPLIN/, "tata_tertib"], [/SANKSI/, "sanksi"],
  [/PEMUTUSAN|PHK/, "phk"], [/UPAH|GAJI|PENGUPAHAN/, "upah"], [/WAKTU KERJA|JAM KERJA/, "jam_kerja"],
  [/PAKAIAN|SERAGAM/, "seragam"], [/PENUTUP|LAIN-LAIN|LAIN LAIN/, "penutup"]];
const URUTAN = ["umum", "penugasan", "ruang_lingkup", "jangka", "tata_tertib", "sanksi", "phk", "upah", "jam_kerja", "seragam", "penutup"];

async function bacaPkwt(berkas) {
  const baris = bacaBaris(await bacaZip(await berkas.arrayBuffer()));
  const pasal = {}; let sekarang = null, sebelum = [], terakhir = 0;
  for (let i = 0; i < baris.length; i++) {
    const polos = baris[i].teks.replace(/\*\*/g, "").trim();
    const m = /^PASAL\s+(\d+)\b/i.exec(polos);
    if (m && !baris[i].butir) {
      const judul = (baris[i + 1]?.teks || "").replace(/\*\*/g, "").trim().toUpperCase();
      let kunci = (KUNCI_JUDUL.find(([r]) => r.test(judul)) || [])[1];
      if (!kunci || pasal[kunci]) kunci = URUTAN[Number(m[1]) - 1];
      if (!kunci || pasal[kunci]) { sekarang = null; continue; }
      pasal[kunci] = []; sekarang = pasal[kunci]; i++; continue;
    }
    if (/^[-\s]*(paraf pihak|head office)/i.test(polos)) continue; // kotak paraf dan kaki surat
    if (sekarang && /^(demikian|pihak pertama$|pihak kedua$)/i.test(polos)) { sekarang = null; continue; }
    if (sekarang) sekarang.push(baris[i].teks); else if (!Object.keys(pasal).length) sebelum.push(polos);
  }
  const sepakat = sebelum.reverse().find(t => /sebagai .+ di .+/i.test(t)) || "";
  const mk = /sebagai\s+(.+?)\s+di\s+(.+?)\s*,\s*dengan ketentuan/i.exec(sepakat);
  for (const k of Object.keys(pasal)) if (!pasal[k].length) delete pasal[k];
  const klien = mk ? mk[2].replace(/\s+(?:Jl\.?|Jalan|Kelurahan|Kecamatan)\s.*$/i, "").trim() : "";
  return { pasal, jabatan: mk ? mk[1].trim() : "", klien };
}

const norma = t => t.replace(/\*\*/g, "").replace(/^\s*(-|\|)\s*/, "").replace(/\s*\|\s*/g, " | ").replace(/\s+/g, " ").trim().toLowerCase();
const garis = t => String(t || "").split("\n").map(norma).filter(Boolean);

// Membandingkan baris file dengan baris templat (urutan tidak dipentingkan).
function bandingkan(file, templat) {
  const f = garis(file.join("\n")), t = garis(templat);
  const sama = f.length === t.length && f.every((x, i) => x === t[i]);
  const tSet = new Set(t), fSet = new Set(f);
  return { sama, baru: file.filter(x => !tSet.has(norma(x)) && norma(x)), hilang: t.filter(x => !fSet.has(x)).length };
}
