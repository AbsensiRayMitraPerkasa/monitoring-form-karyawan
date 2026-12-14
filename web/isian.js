// Daftar isian satu lokasi; admin bisa melihat, mengedit, dan menghapus.
const $ = (s, el = document) => el.querySelector(s);
const dialog = $("#dialog");
const idLokasi = Number(new URLSearchParams(location.search).get("lokasi"));
let data = null;

// [kunci, label, pilihan] — pilihan kosong berarti isian teks. Sama dengan form karyawan.
const KOLOM = [
  ["bagian", "Bagian kerja", ["KEAMANAN (SECURITY)", "KEBERSIHAN (CLEANING SERVICE)", "PENGEMUDI (DRIVER)",
    "PRAMUBAKTI /ADMINISTRASI / PTSP / FO", "PENGAWAS (LEADER)", "PRODUKSI", "TEKNISI", "SALES", "TENAGA LAPANGAN"]],
  ["divisi", "Divisi produksi", []],
  ["kontrak", "Masa kontrak", ["Harian Lepas", "Bulanan", "Borong / Mingguan"]],
  ["nama", "Nama lengkap"],
  ["tempat_lahir", "Tempat lahir"],
  ["tgl_lahir", "Tanggal lahir"],
  ["kelamin", "Jenis kelamin", ["Laki-laki", "Perempuan"]],
  ["nikah", "Status pernikahan", ["Belum menikah", "Menikah", "Cerai hidup", "Cerai mati"]],
  ["agama", "Agama", ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"]],
  ["alamat", "Alamat"],
  ["hp", "Nomor HP"],
  ["email", "Email"],
  ["nik", "NIK"],
  ["kk", "Nomor KK"],
  ["ibu", "Nama ibu kandung"],
  ["bank", "Nama bank"],
  ["rekening", "Nomor rekening"],
  ["pemilik", "Pemilik rekening"],
  ["baju", "Ukuran baju", ["S", "M", "L", "XL", "XXL", "L4", "L5", "L6", "L7"]],
  ["celana", "Ukuran celana", ["30", "32", "34", "36", "38", "40", "42", "44"]],
  ["sepatu", "Ukuran sepatu", ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47"]],
];
const BOLEH_KOSONG = ["divisi", "kontrak", "bank", "rekening", "pemilik"];
const BAGIAN = KOLOM[0][2];
let templat = [];          // semua template di semua lokasi (tanpa isi file)
const dipilih = new Set(); // id karyawan yang dicentang

const aman = t => String(t ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tanggal = t => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

function pesan(teks) {
  $("#pesan").textContent = teks;
  $("#pesan").hidden = !teks;
}

function gambar() {
  const q = $("#cari").value.trim().toLowerCase();
  const tampil = data.isian.filter(i => i.nama.toLowerCase().includes(q) || i.nik.includes(q));
  const terisi = data.isian.filter(i => !i.uji).length; // isian uji tidak dihitung
  $("#judul").textContent = data.nama;
  $("#ringkas").innerHTML = [
    [data.anggota, "Total anggota"], [terisi, "Sudah mengisi"], [Math.max(0, data.anggota - terisi), "Belum mengisi"],
  ].map(([n, t]) => `<div class="angka"><b>${n.toLocaleString("id-ID")}</b><span>${t}</span></div>`).join("");
  $("#hasil").textContent = data.isian.length ? `Menampilkan ${tampil.length} dari ${data.isian.length} isian` : "Belum ada karyawan yang mengisi.";
  $("#daftar").innerHTML = tampil.map(i => `
    <li class="baris" data-id="${i.id}">
      <input type="checkbox" class="pilihan" aria-label="Pilih ${aman(i.nama)}" ${dipilih.has(i.id) ? "checked" : ""}>
      <div class="info">
        <span class="nama">${aman(i.nama)}</span>${i.uji ? ' <span class="lencana abu">UJI</span>' : ""}
        <span class="rinci">${aman(i.bagian)}${i.divisi ? " · " + aman(i.divisi) : ""}${i.kontrak ? " · " + aman(i.kontrak) : ""}</span>
        <span class="slug">NIK ${aman(i.nik)} · HP ${aman(i.hp)}</span>
        <span class="rinci">Baju ${aman(i.baju)} · Celana ${aman(i.celana)} · Sepatu ${aman(i.sepatu)} · dikirim ${tanggal(i.dibuat)}${i.akun_email ? " oleh " + aman(i.akun_email) : ""}${i.diubah ? " · diubah " + tanggal(i.diubah) : ""}</span>
      </div>
      <div class="tombol">
        <button class="btn" data-aksi="edit">Lihat / Edit</button>
        <button class="btn merah" data-aksi="hapus">Hapus</button>
      </div>
    </li>`).join("");
  $("#semua").checked = tampil.length > 0 && tampil.every(i => dipilih.has(i.id));
  gambarTemplat();
}

function buka(isi) {
  dialog.innerHTML = isi;
  dialog.showModal();
}

function isianKolom(i, [kunci, label, pilihan]) {
  if (kunci === "divisi") {
    if (!data.divisi) return "";
    pilihan = data.divisi;
  }
  const nilai = i[kunci] ?? "";
  const wajib = BOLEH_KOSONG.includes(kunci) ? "" : "required";
  const masukan = pilihan
    ? `<select name="${kunci}" ${wajib}><option value="">—</option>${pilihan.map(p =>
        `<option ${p === nilai ? "selected" : ""}>${aman(p)}</option>`).join("")}</select>`
    : kunci === "alamat"
      ? `<textarea name="alamat" rows="3" ${wajib}>${aman(nilai)}</textarea>`
      : `<input name="${kunci}" ${kunci === "tgl_lahir" ? 'type="date"' : ""} value="${aman(nilai)}" ${wajib}>`;
  return `<label data-kolom="${kunci}">${label} ${masukan}</label>`;
}

// Divisi dan masa kontrak hanya untuk bagian PRODUKSI.
function aturProduksi() {
  const form = $("form", dialog);
  if (!form) return;
  const produksi = form.elements.bagian.value === "PRODUKSI";
  for (const kunci of ["divisi", "kontrak"]) {
    const el = form.elements[kunci];
    if (!el) continue;
    el.closest("label").hidden = !produksi;
    el.required = produksi;
  }
}

function formIsian(i) {
  buka(`
    <form data-id="${i.id}">
      <h3>${aman(i.nama)}</h3>
      <div class="kolom">${KOLOM.map(k => isianKolom(i, k)).join("")}</div>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
  aturProduksi();
}

async function muat() {
  try {
    [data, templat] = await Promise.all([rpc("mf_daftar_isian", { p_lokasi_id: idLokasi }), rpc("mf_daftar_templat")]);
    if (!data) return pesan("Lokasi tidak ditemukan.");
    pesan("");
    gambar();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return location.replace("index.html");
    pesan(e.message);
  }
}

async function ubah(nama, isi) {
  try {
    await rpc(nama, isi);
  } catch (e) {
    $(".galat", dialog).textContent = e.message;
    return;
  }
  dialog.close();
  await muat();
}

dialog.addEventListener("change", e => { if (e.target.name === "bagian") aturProduksi(); });

dialog.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "formTemplat") return simpanTemplat(form);
  if (form.id === "formPkwt") return buatPkwt(form);
  const isi = Object.fromEntries(new FormData(form));
  for (const k of ["hp", "nik", "kk", "rekening"]) isi[k] = isi[k].replace(/[\s.+-]/g, "");
  const simpan = $(".btn.utama", form);
  simpan.disabled = true;
  await ubah("mf_simpan_isian", { p_id: Number(form.dataset.id), p_data: isi });
  simpan.disabled = false;
});

document.addEventListener("click", e => {
  const tombol = e.target.closest("[data-aksi]");
  if (!tombol) return;
  const aksi = tombol.dataset.aksi;
  const id = Number(tombol.closest("[data-id]")?.dataset.id);
  const i = data?.isian.find(x => x.id === id);

  if (aksi === "templat") formTemplat();
  else if (aksi === "unduh-templat") unduhTemplat(tombol.dataset.bagian);
  else if (aksi === "buang-templat") hapusTemplat(tombol.dataset.bagian);
  else if (aksi === "buang-templat-ya") ubah("mf_hapus_templat", { p_lokasi_id: idLokasi, p_bagian: tombol.dataset.bagian });
  else if (aksi === "pkwt") formPkwt();
  else if (aksi === "edit") formIsian(i);
  else if (aksi === "tutup") dialog.close();
  else if (aksi === "hapus") buka(`
    <div data-id="${i.id}">
      <h3>Hapus isian?</h3>
      <p class="galat" role="alert"></p>
      <p>Data <b>${aman(i.nama)}</b> akan dihapus permanen. Karyawan itu bisa mengisi form lagi.</p>
      <div class="kaki">
        <button class="btn" data-aksi="tutup">Batal</button>
        <button class="btn merah isi" data-aksi="hapus-ya">Ya, hapus</button>
      </div>
    </div>`);
  else if (aksi === "hapus-ya") ubah("mf_hapus_isian", { p_id: id });
});

// ---------- Template dan dokumen PKWT ----------
const milikLokasi = () => templat.filter(t => t.lokasi_id === idLokasi);

function gambarTemplat() {
  $("#templat").innerHTML = milikLokasi().map(t => `
    <li class="baris">
      <div class="info"><span class="nama">${aman(t.bagian)}</span><span class="rinci">${aman(t.nama_file)}</span></div>
      <div class="tombol">
        <button class="btn" data-aksi="unduh-templat" data-bagian="${aman(t.bagian)}">Unduh</button>
        <button class="btn merah" data-aksi="buang-templat" data-bagian="${aman(t.bagian)}">Hapus</button>
      </div>
    </li>`).join("") || "<li class='hasil'>Belum ada template.</li>";
}

const keBase64 = b => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const dariBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function unduh(nama, isi) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([isi]));
  a.download = nama.replace(/[\\/:*?"<>|]+/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

const ambilTemplat = (lokasi, bagian) => rpc("mf_ambil_templat", { p_lokasi_id: lokasi, p_bagian: bagian });

async function unduhTemplat(bagian) {
  try {
    const t = await ambilTemplat(idLokasi, bagian);
    unduh(t.nama_file, dariBase64(t.isi));
  } catch (e) { pesan(e.message); }
}

function hapusTemplat(bagian) {
  buka(`
    <div>
      <h3>Hapus template?</h3>
      <p class="galat" role="alert"></p>
      <p>Template <b>${aman(bagian)}</b> di lokasi ini akan dihapus.</p>
      <div class="kaki">
        <button class="btn" data-aksi="tutup">Batal</button>
        <button class="btn merah isi" data-aksi="buang-templat-ya" data-bagian="${aman(bagian)}">Ya, hapus</button>
      </div>
    </div>`);
}

function formTemplat() {
  const lain = templat.filter(t => t.lokasi_id !== idLokasi);
  buka(`
    <form id="formTemplat">
      <h3>Pasang template PKWT</h3>
      <label>Bagian kerja <select name="bagian" required>${BAGIAN.map(b => `<option>${aman(b)}</option>`).join("")}</select></label>
      <label>File Word (.docx) <input name="berkas" type="file" accept=".docx"></label>
      ${lain.length ? `<label>atau salin dari lokasi lain <select name="salin"><option value="">—</option>${lain.map(t =>
        `<option value="${templat.indexOf(t)}">${aman(t.lokasi)} — ${aman(t.bagian)}</option>`).join("")}</select></label>` : ""}
      <p class="sub">Penanda yang diisi otomatis: {NOMOR} {HARI} {TANGGAL} {BULAN} {TAHUN} {TANGGAL_SURAT} {NAMA} {NIK} {TEMPAT_LAHIR} {TANGGAL_LAHIR} {ALAMAT} {MULAI} {SELESAI}</p>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
}

async function simpanTemplat(form) {
  const galat = t => { $(".galat", form).textContent = t; };
  const file = form.elements.berkas.files[0];
  const salin = form.elements.salin?.value;
  if (!file && !salin) return galat("Pilih file Word atau template yang disalin.");
  const tombol = $(".btn.utama", form);
  tombol.disabled = true;
  try {
    let nama, isi;
    if (file) {
      if (file.size > 2000000) throw new Error("File terlalu besar (maksimal 2 MB). Kecilkan gambar di dalamnya.");
      const byte = new Uint8Array(await file.arrayBuffer());
      if (!bacaZip(byte).some(e => e.nama === "word/document.xml")) throw new Error("File itu bukan file Word (.docx).");
      [nama, isi] = [file.name, keBase64(byte)];
    } else {
      const sumber = templat[Number(salin)];
      ({ nama_file: nama, isi } = await ambilTemplat(sumber.lokasi_id, sumber.bagian));
    }
    await ubah("mf_simpan_templat", { p_lokasi_id: idLokasi, p_bagian: form.elements.bagian.value, p_nama_file: nama, p_isi: isi });
  } catch (e) { galat(e.message); }
  tombol.disabled = false;
}

function formPkwt() {
  if (!dipilih.size) return pesan("Centang dulu karyawan yang mau dibuatkan PKWT.");
  pesan("");
  const hariIni = new Date().toLocaleDateString("en-CA");
  buka(`
    <form id="formPkwt">
      <h3>Buat PKWT (${dipilih.size} orang)</h3>
      <div class="kolom">
        <label>Nomor urut pertama <input name="nomor" inputmode="numeric" pattern="[0-9]+" required value="1"></label>
        <label>Tanggal surat <input name="surat" type="date" required value="${hariIni}"></label>
        <label>Mulai kontrak <input name="mulai" type="date" required></label>
        <label>Selesai kontrak <input name="selesai" type="date" required></label>
      </div>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Unduh Word</button>
      </div>
    </form>`);
}

const tgl = (s, pilihan = { day: "2-digit", month: "long", year: "numeric" }) =>
  s ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", pilihan) : "";

async function buatPkwt(form) {
  const galat = t => { $(".galat", form).textContent = t; };
  const f = Object.fromEntries(new FormData(form));
  if (f.selesai < f.mulai) return galat("Tanggal selesai lebih awal dari tanggal mulai.");
  const orang = data.isian.filter(i => dipilih.has(i.id));
  const tanpa = [...new Set(orang.map(i => i.bagian).filter(b => !milikLokasi().some(t => t.bagian === b)))];
  if (tanpa.length) return galat("Belum ada template untuk bagian: " + tanpa.join(", "));
  const belumLengkap = orang.filter(i => !i.tempat_lahir || !i.tgl_lahir).map(i => i.nama);
  if (belumLengkap.length) return galat("Tempat/tanggal lahir belum diisi: " + belumLengkap.join(", "));
  const tombol = $(".btn.utama", form);
  tombol.disabled = true;
  try {
    const simpanan = {}, takDikenal = new Set(), hasil = [];
    let nomor = Number(f.nomor);
    for (const i of orang) {
      simpanan[i.bagian] ||= dariBase64((await ambilTemplat(idLokasi, i.bagian)).isi);
      const nilai = {
        NOMOR: String(nomor), HARI: tgl(f.surat, { weekday: "long" }), TANGGAL: tgl(f.surat, { day: "2-digit" }),
        BULAN: tgl(f.surat, { month: "long" }), TAHUN: f.surat.slice(0, 4), TANGGAL_SURAT: tgl(f.surat),
        NAMA: i.nama, NIK: i.nik, TEMPAT_LAHIR: i.tempat_lahir, TANGGAL_LAHIR: tgl(i.tgl_lahir),
        ALAMAT: i.alamat, MULAI: tgl(f.mulai), SELESAI: tgl(f.selesai),
      };
      hasil.push({ nama: `PKWT ${nomor} ${i.nama}.docx`, isi: await isiDocx(simpanan[i.bagian], nilai, takDikenal) });
      nomor++;
    }
    if (hasil.length === 1) unduh(hasil[0].nama, hasil[0].isi);
    else unduh(`PKWT ${data.nama}.zip`, buatZip(hasil.map(h => berkas(h.nama.replace(/[\\/:*?"<>|]+/g, "-"), h.isi))));
    dialog.close();
    if (takDikenal.size) pesan("Penanda ini tidak dikenal dan dibiarkan: " + [...takDikenal].join(" "));
  } catch (e) { galat(e.message); }
  tombol.disabled = false;
}

document.addEventListener("change", e => {
  if (e.target.id === "semua") {
    $("#daftar").querySelectorAll("[data-id]").forEach(li => {
      const centang = $(".pilihan", li);
      centang.checked = e.target.checked;
      dipilih[e.target.checked ? "add" : "delete"](Number(li.dataset.id));
    });
  } else if (e.target.classList.contains("pilihan")) {
    dipilih[e.target.checked ? "add" : "delete"](Number(e.target.closest("[data-id]").dataset.id));
  }
});

$("#cari").addEventListener("input", () => data && gambar());
if (sesi()) muat(); else location.replace("index.html");
