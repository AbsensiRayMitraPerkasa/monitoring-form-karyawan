// Daftar isian satu lokasi; admin bisa melihat, mengedit, dan menghapus.
const $ = (s, el = document) => el.querySelector(s);
const dialog = $("#dialog");
const idLokasi = Number(new URLSearchParams(location.search).get("lokasi"));
let data = null;

// [kunci, label, pilihan] — pilihan kosong berarti isian teks. Sama dengan form karyawan.
const KOLOM = [
  ["bagian", "Bagian kerja", ["KEAMANAN (SECURITY)", "KEBERSIHAN (CLEANING SERVICE)", "PENGEMUDI (DRIVER)",
    "PRAMUBAKTI /ADMINISTRASI / PTSP / FO", "PENGAWAS (LEADER)", "PRODUKSI", "TEKNISI", "SALES", "TENAGA LAPANGAN"]],
  ["jabatan", "Sub bagian", ["CHIEF", "KOMANDAN REGU", "WAKIL KOMANDAN REGU", "ANGGOTA", "KOORDINATOR"]],
  ["penempatan", "Penempatan anggota", ["SEKPRI", "SEKWAN", "PKD"]],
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
  ["celana", "Ukuran celana", ["30", "32", "34", "36", "38", "40", "42", "44", "46", "48", "50"]],
  ["sepatu", "Ukuran sepatu", ["37", "38", "39", "40", "41", "42", "43", "44", "45"]],
];
const BOLEH_KOSONG = ["jabatan", "penempatan", "divisi", "kontrak", "bank", "rekening", "pemilik"];
const BAGIAN = KOLOM[0][2];
let diatur = [];           // lokasi+bagian yang aturan PKWT-nya sudah disimpan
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
        <span class="rinci">${aman(i.bagian)}${i.jabatan ? " · " + aman(i.jabatan) : ""}${i.penempatan ? " · " + aman(i.penempatan) : ""}${i.divisi ? " · " + aman(i.divisi) : ""}${i.kontrak ? " · " + aman(i.kontrak) : ""}</span>
        <span class="slug">NIK ${aman(i.nik)} · HP ${aman(i.hp)}</span>
        <span class="rinci">Baju ${aman(i.baju)} · Celana ${aman(i.celana)} · Sepatu ${aman(i.sepatu)} · dikirim ${tanggal(i.dibuat)}${i.akun_email ? " oleh " + aman(i.akun_email) : ""}${i.diubah ? " · diubah " + tanggal(i.diubah) : ""}</span>
      </div>
      <div class="tombol">
        <button class="btn" data-aksi="edit">Lihat / Edit</button>
        <button class="btn merah" data-aksi="hapus">Hapus</button>
      </div>
    </li>`).join("");
  $("#semua").checked = tampil.length > 0 && tampil.every(i => dipilih.has(i.id));
  gambarAturan();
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

// Sub bagian mengikuti bagian kerja; divisi dan masa kontrak hanya untuk PRODUKSI.
function aturProduksi() {
  const form = $("form", dialog);
  if (!form) return;
  const bagian = form.elements.bagian.value, produksi = bagian === "PRODUKSI";
  const security = bagian === "KEAMANAN (SECURITY)", cs = bagian === "KEBERSIHAN (CLEANING SERVICE)";
  const jabatan = form.elements.jabatan;
  jabatan.closest("label").hidden = !security && !cs;
  for (const o of jabatan.options) {
    o.hidden = o.disabled = Boolean(o.value) && (security ? o.value === "KOORDINATOR" : !["KOORDINATOR", "ANGGOTA"].includes(o.value));
  }
  if (jabatan.selectedOptions[0]?.disabled || (!security && !cs)) jabatan.value = "";
  const anggota = security && jabatan.value === "ANGGOTA";
  form.elements.penempatan.closest("label").hidden = !anggota;
  if (!anggota) form.elements.penempatan.value = "";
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
      <fieldset class="berkas" id="kotakBerkas" data-folder="${aman(i.folder)}">
        <legend>Foto dan dokumen</legend>
        <p class="sub">Langsung tersimpan saat dipilih (tidak perlu klik Simpan). Foto diperkecil otomatis; PDF maksimal 5 MB.</p>
        <div id="daftarBerkas">Memuat…</div>
      </fieldset>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
  aturProduksi();
  gambarBerkas();
}

// Foto dan dokumen satu karyawan: lihat, ganti, atau hapus langsung di penyimpanan.
async function gambarBerkas() {
  const kotak = $("#kotakBerkas"); if (!kotak) return;
  const isi = $("#daftarBerkas"), folder = kotak.dataset.folder;
  let ada;
  try { ada = await daftarBerkas(folder); } catch (e) { isi.textContent = e.message; return; }
  isi.innerHTML = JENIS_BERKAS.map(([jenis, label]) => `
    <div class="berkasBaris" data-jenis="${jenis}">
      <span class="bn">${label}</span>
      <span class="bs ${ada[jenis] ? "ada" : ""}">${ada[jenis] ? "Ada (" + aman(ada[jenis].split(".").pop().toUpperCase()) + ")" : "Belum ada"}</span>
      <span class="bt">
        ${ada[jenis] ? `<button type="button" class="btn kecil" data-aksi="berkas-lihat" data-nama="${aman(ada[jenis])}">Lihat</button>` : ""}
        <label class="btn kecil">${ada[jenis] ? "Ganti" : "Unggah"}<input type="file" hidden accept="application/pdf,image/*" data-berkas="${jenis}"></label>
        ${ada[jenis] ? `<button type="button" class="btn kecil merah" data-aksi="berkas-hapus" data-nama="${aman(ada[jenis])}">Hapus</button>` : ""}
      </span>
    </div>`).join("");
}

async function ubahBerkas(kerja) {
  const kotak = $("#kotakBerkas"), galat = $(".galat", dialog);
  galat.textContent = "";
  try { await kerja(kotak.dataset.folder); } catch (e) {
    galat.textContent = e.message === "besar" ? "File terlalu besar (maksimal 5 MB)." : e.message;
  }
  await gambarBerkas();
}

async function muat() {
  try {
    [data, diatur] = await Promise.all([rpc("mf_daftar_isian", { p_lokasi_id: idLokasi }), rpc("mf_pkwt_daftar")]);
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

dialog.addEventListener("change", e => { if (["bagian", "jabatan"].includes(e.target.name)) aturProduksi(); });

dialog.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "formAturan") return simpanAturan(form);
  if (form.id === "formSederhana") return simpanSederhana(form);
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

  if (aksi === "atur") formSederhana(tombol.dataset.bagian);
  else if (aksi === "atur-lain") formSederhana($("#bagianLain").value);
  else if (aksi === "teks-pasal") formAturan(tombol.closest("form").dataset.bagian);
  else if (aksi === "pkwt") formPkwt();
  else if (aksi === "word") formWord();
  else if (aksi === "excel") unduhRekap();
  else if (aksi === "edit") formIsian(i);
  else if (aksi === "tutup") dialog.close();
  else if (["tebal", "butir", "tabel"].includes(aksi)) alatTulis(aksi, tombol.closest(".kolomAtur").querySelector("textarea"));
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
  else if (aksi === "berkas-lihat") ubahBerkas(async f => window.open(await tautanBerkas(f, tombol.dataset.nama), "_blank", "noopener"));
  else if (aksi === "berkas-hapus") ubahBerkas(f => hapusBerkas(f, tombol.dataset.nama));
});

// ---------- Aturan dan dokumen PKWT ----------
// [kunci, label, jumlah baris] — baris 1 berarti isian pendek.
const ATUR_KLIEN = [
  ["klien", "Nama klien / tempat kerja", 1], ["jabatan", "Jabatan", 1], ["kode", "Kode nomor surat", 1],
  ["tempat_ttd", "Tempat tanda tangan", 1],
];
// Isi tiap pasal, berurutan seperti di surat. Pasal yang isinya kosong dilewati dan nomor menyesuaikan.
const ATUR_PASAL = [
  ["umum", "Pasal 1 — Ketentuan umum", 6], ["penugasan", "Pasal 2 — Penugasan dan penempatan", 4],
  ["ruang_lingkup", "Pasal 3 — Ruang lingkup pekerjaan", 8],
  ["evaluasi", "Pasal 4 — Jangka waktu: perpanjangan dan evaluasi (tanggal mulai-selesai terisi otomatis)", 4],
  ["tata_tertib", "Pasal 5 — Tata tertib dan disiplin kerja", 8],
  ["kewajiban", "Kewajiban dan aturan bekerja (boleh kosong)", 5], ["sanksi", "Pasal 6 — Sanksi", 12],
  ["phk", "Pasal 7 — Pemutusan hubungan kerja", 12], ["tunjangan", "Pasal 8 — Tunjangan lain (boleh kosong)", 3],
  ["jam_kerja", "Pasal 9 — Waktu kerja (hari dan jam kerja diisi di form utama)", 6],
  ["seragam", "Pasal 10 — Pakaian dinas", 3], ["penutup", "Pasal 11 — Penutup", 8],
];
// Judul pasal bawaan boleh diganti; kolom dibuat dari daftar ini.
const ATUR_JUDUL = [["umum", "Ketentuan umum"], ["penugasan", "Penugasan dan penempatan"], ["ruang_lingkup", "Ruang lingkup pekerjaan"],
  ["jangka", "Jangka waktu"], ["tata_tertib", "Tata tertib dan disiplin kerja"], ["sanksi", "Ketentuan pemberian sanksi"],
  ["phk", "Pemutusan hubungan kerja"], ["upah", "Pengupahan / gaji"], ["jam_kerja", "Waktu kerja"],
  ["seragam", "Pakaian dinas"], ["penutup", "Penutup"]].map(([k, v]) => ["judul_" + k, "Judul pasal: " + v + " (kosong = bawaan)", 1]);
const ATUR_TETAP = [
  ["pembuka", "Kalimat pembuka surat (kosong = bawaan; pakai {HARI} {TANGGAL} {BULAN} {TAHUN})", 2],
  ["sepakat", "Kalimat sebelum Pasal 1 (kosong = bawaan; pakai {JABATAN} {KLIEN})", 2],
  ["penanda_nama", "Nama penanda tangan perusahaan", 1], ["penanda_jabatan", "Jabatan penanda tangan", 1],
  ["alamat_perusahaan", "Alamat perusahaan", 1], ["jenis_usaha", "Jenis usaha", 1], ["kontak", "Alamat dan kontak di kaki surat", 4],
];
const SEMUA_ATUR = [...ATUR_KLIEN, ...ATUR_PASAL, ...ATUR_JUDUL, ...ATUR_TETAP];
const WAJIB_PKWT = [["klien", "nama klien"], ["gaji", "gaji"], ["mulai", "mulai kontrak"], ["selesai", "selesai kontrak"],
  ["tempat_ttd", "tempat tanda tangan"], ["jabatan", "jabatan"], ["ruang_lingkup", "ruang lingkup (Ubah teks pasal)"]];

function gambarAturan() {
  const semua = [...BAGIAN, ...KUNCI_PKWT];
  const ada = new Set([...data.isian.map(kunciPkwt), ...diatur.filter(t => t.lokasi_id === idLokasi).map(t => t.bagian)]);
  const tampil = semua.filter(k => ada.has(k));
  const siap = k => diatur.some(t => t.lokasi_id === idLokasi && t.bagian === k && t.siap);
  $("#aturan").innerHTML = tampil.map(k => `
    <li class="baris">
      <div class="info"><span class="nama">${aman(namaKunci(k))}</span> <span class="lencana ${siap(k) ? "" : "abu"}">${siap(k) ? "SUDAH DIATUR" : "BELUM DIATUR"}</span></div>
      <div class="tombol"><button class="btn" data-aksi="atur" data-bagian="${aman(k)}">Atur</button></div>
    </li>`).join("");
  $("#bagianLain").innerHTML = semua.filter(k => !ada.has(k)).map(k => `<option value="${aman(k)}">${aman(namaKunci(k))}</option>`).join("");
}

// Form utama: hanya hal yang berbeda tiap lokasi. Teks pasal mengikuti templat bagian kerja.
async function formSederhana(kunci) {
  let v;
  try {
    const isi = await ambilAturan(kunci);
    v = awalPkwt(isi, kunci);
    const tetangga = !v.alamat_klien && diatur.find(t => t.lokasi_id === idLokasi && t.siap);
    if (tetangga) v.alamat_klien = (await rpc("mf_pkwt_ambil", { p_lokasi_id: idLokasi, p_bagian: tetangga.bagian })).alamat_klien ?? "";
  } catch (e) { return pesan(e.message); }
  const teks = (k, label, attr = "") => `<label>${label} <input name="${k}" value="${aman(v[k])}" ${attr}></label>`;
  const pilih = (k, label, opsi) => `<label>${label} <select name="${k}">${opsi.map(([o, t]) =>
    `<option value="${o}" ${String(v[k]) === o ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  const lain = diatur.filter(t => t.siap && !(t.lokasi_id === idLokasi && t.bagian === kunci));
  buka(`
    <form id="formSederhana" data-bagian="${aman(kunci)}">
      <h3>PKWT — ${aman(namaKunci(kunci))}</h3>
      ${lain.length ? `<label>Salin isian dari <select id="salinSederhana"><option value="">—</option>${lain.map(t =>
        `<option value="${diatur.indexOf(t)}">${aman(t.lokasi)} — ${aman(namaKunci(t.bagian))}</option>`).join("")}</select></label>` : ""}
      <fieldset class="berkas"><legend>Upah & masa kontrak</legend><div class="kolom">
        ${teks("gaji", "Gaji pokok", 'required placeholder="mis. 2400351 atau UMK Kota Semarang"')}
        ${teks("tunjangan_jabatan", "Tunjangan jabatan (kosong = tidak ada)", 'placeholder="mis. 100000"')}
        ${teks("mulai", "Mulai kontrak", 'type="date" required')}
        ${teks("selesai", "Selesai kontrak", 'type="date" required')}
      </div></fieldset>
      <fieldset class="berkas"><legend>Hak karyawan</legend><div class="kolom">
        ${PILIHAN_YA.map(([k, label]) => pilih(k, label, [["ya", "Ya, dapat"], ["tidak", "Tidak"]])).join("")}
      </div></fieldset>
      <fieldset class="berkas"><legend>Waktu kerja</legend><div class="kolom">
        ${pilih("hari_kerja", "Hari kerja", [...[1, 2, 3, 4, 5, 6, 7].map(n => [String(n), `${n} hari seminggu`]), ["", "Sesuai templat"]])}
        ${pilih("evaluasi_bulan", "Evaluasi kinerja", [1, 2, 3, 6, 12].map(n => [String(n), `Setiap ${n} bulan`]))}
      </div>
      <label class="shift">Jam / shift kerja <small>satu baris untuk satu shift</small>
        <textarea name="jam_shift" rows="5" placeholder="Shift Pagi: 07.00 - 15.00">${aman(v.jam_shift)}</textarea></label></fieldset>
      <fieldset class="berkas"><legend>Klien & tanda tangan</legend><div class="kolom">
        ${teks("klien", "Nama klien", "required")}
        ${teks("alamat_klien", "Alamat klien")}
        ${teks("tempat_ttd", "Tempat tanda tangan", "required")}
        ${teks("kode", "Kode nomor surat (kosong = otomatis)", `placeholder="${kodeLokasi(data.nama)}"`)}
      </div></fieldset>
      <p class="sub">Tanggal surat otomatis mengikuti hari PKWT dibuat.</p>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="teks-pasal">Ubah teks pasal</button>
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
}

async function salinSederhana(nomor) {
  const form = $("#formSederhana"), sumber = diatur[Number(nomor)];
  try {
    const isi = awalPkwt(await rpc("mf_pkwt_ambil", { p_lokasi_id: sumber.lokasi_id, p_bagian: sumber.bagian }), sumber.bagian);
    for (const k of KOLOM_SEDERHANA) if (!["klien", "alamat_klien", "tempat_ttd", "kode"].includes(k)) form.elements[k].value = isi[k];
  } catch (e) { $(".galat", form).textContent = e.message; }
}

async function simpanSederhana(form) {
  const isi = Object.fromEntries(new FormData(form));
  if (isi.selesai < isi.mulai) return void ($(".galat", form).textContent = "Tanggal selesai lebih awal dari tanggal mulai.");
  const tombol = $(".btn.utama", form);
  tombol.disabled = true;
  await ubah("mf_pkwt_simpan", { p_lokasi_id: idLokasi, p_bagian: form.dataset.bagian, p_isi: isi });
  tombol.disabled = false;
}

// Teks tersimpan, dilengkapi nama klien dan kode bawaan dari nama lokasi.
async function ambilAturan(bagian, lokasi = idLokasi) {
  const isi = await rpc("mf_pkwt_ambil", { p_lokasi_id: lokasi, p_bagian: bagian });
  isi.klien ||= data.nama;
  return isi;
}

const kolomAturan = (isi, [kunci, label, baris]) => baris === 1
  ? `<label>${label} <input name="${kunci}" value="${aman(isi[kunci])}"></label>`
  : `<div class="kolomAtur"><div class="alat" aria-label="Alat tulis">
       <button type="button" class="btn kecil" data-aksi="tebal" title="Cetak tebal teks yang disorot"><b>B</b></button>
       <button type="button" class="btn kecil" data-aksi="butir" title="Tambah butir bernomor">+ Butir</button>
       <button type="button" class="btn kecil" data-aksi="tabel" title="Tambah tabel">+ Tabel</button></div>
     <label>${label} <textarea name="${kunci}" rows="${baris}">${aman(isi[kunci])}</textarea></label></div>`;

async function formAturan(bagian) {
  let isi;
  try { isi = await ambilAturan(bagian); } catch (e) { return pesan(e.message); }
  const lain = diatur.filter(t => !(t.lokasi_id === idLokasi && t.bagian === bagian));
  buka(`
    <form id="formAturan" data-bagian="${aman(bagian)}">
      <h3>Teks pasal — ${aman(namaKunci(bagian))}</h3>
      <div class="kolom">
        <label>Isi awal dari templat bagian kerja <select id="templat"><option value="">—</option>${[...BAGIAN, ...KUNCI_PKWT].map(b =>
          `<option value="${aman(b)}">${aman(namaKunci(b))}</option>`).join("")}</select></label>
        ${lain.length ? `<label>Salin dari lokasi lain <select id="salinDari"><option value="">—</option>${lain.map(t =>
          `<option value="${diatur.indexOf(t)}">${aman(t.lokasi)} — ${aman(namaKunci(t.bagian))}</option>`).join("")}</select></label>` : ""}
      </div>
      <div class="unggah" id="zonaFile">
        <b>Tambahkan templat dari file PKWT (.docx)</b>
        <span>Seret file ke sini atau <label class="btn kecil">pilih file<input type="file" id="berkasPkwt" accept=".docx" hidden></label></span>
        <small>File dibaca di browser Anda dan tidak diunggah. Tiap pasal dibandingkan dengan templat bagian kerja ini; yang sama dibiarkan seperti templat, yang berbeda ditandai untuk diperiksa.</small>
      </div>
      <div id="hasilPeriksa"></div>
      <p class="sub">Awali baris dengan "- " untuk butir bernomor, dua spasi lalu "- " untuk butir huruf, dan "| a | b |" untuk tabel (baris pertama jadi judul kolom).
        Cetak tebal: apit dengan **dua bintang**, atau sorot teks lalu klik <b>B</b>. {KLIEN}, {JABATAN}, {GAJI}, {MULAI}, {SELESAI} terisi otomatis.
        Isi templat atau salinan hanya mengisi form; baru tersimpan setelah Simpan.</p>
      <div class="atur">${ATUR_KLIEN.map(k => kolomAturan(isi, k)).join("")}
        ${ATUR_PASAL.map(k => kolomAturan(isi, k)).join("")}
        <details><summary>Judul pasal (jarang diubah)</summary>${ATUR_JUDUL.map(k => kolomAturan(isi, k)).join("")}</details>
        <details><summary>Surat dan perusahaan (jarang diubah)</summary>${ATUR_TETAP.map(k => kolomAturan(isi, k)).join("")}</details>
      </div>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
}

// Alat tulis di atas kolom teks: tebal, butir, tabel.
function alatTulis(aksi, kolom) {
  const { selectionStart: a, selectionEnd: b, value: v } = kolom;
  const sisip = (teks, awal, akhir) => {
    kolom.value = v.slice(0, a) + teks + v.slice(b);
    kolom.focus();
    kolom.setSelectionRange(a + awal, a + (akhir ?? awal));
  };
  const baris = a === 0 || v[a - 1] === "\n" ? "" : "\n";
  if (aksi === "tebal") sisip(`**${v.slice(a, b)}**`, 2, 2 + (b - a));
  else if (aksi === "butir") sisip(`${baris}- `, baris.length + 2);
  else if (aksi === "tabel") sisip(`${baris}| Kolom 1 | Kolom 2 | Kolom 3 |\n| isi | isi | isi |\n`, baris.length + 2, baris.length + 10);
}

// Mengisi form dari lokasi lain tanpa menimpa identitas klien ini; baru tersimpan setelah Simpan.
async function salinAturan(nomor) {
  const form = $("#formAturan");
  const sumber = diatur[Number(nomor)];
  try {
    const isi = await rpc("mf_pkwt_ambil", { p_lokasi_id: sumber.lokasi_id, p_bagian: sumber.bagian });
    for (const [kunci] of SEMUA_ATUR) {
      if (!["klien", "kode", "tempat_ttd"].includes(kunci)) form.elements[kunci].value = isi[kunci] ?? "";
    }
  } catch (e) { $(".galat", form).textContent = e.message; }
}

// Templat: isi baku sebuah bagian kerja (tanpa aturan lokasi mana pun).
async function muatTemplat(bagian) {
  const form = $("#formAturan");
  try {
    const isi = await rpc("mf_pkwt_ambil", { p_lokasi_id: 0, p_bagian: bagian });
    for (const [kunci] of SEMUA_ATUR) {
      if (!["klien", "kode", "tempat_ttd", "gaji"].includes(kunci)) form.elements[kunci].value = isi[kunci] ?? "";
    }
  } catch (e) { $(".galat", form).textContent = e.message; }
}

// Memeriksa file PKWT yang diseret: isi form dari file, tandai pasal yang sama dan yang berbeda dari templat.
const LABEL_PASAL = { umum: "Pasal 1 — Ketentuan umum", penugasan: "Pasal 2 — Penugasan", ruang_lingkup: "Pasal 3 — Ruang lingkup",
  jangka: "Pasal 4 — Jangka waktu", tata_tertib: "Pasal 5 — Tata tertib", sanksi: "Pasal 6 — Sanksi", phk: "Pasal 7 — PHK",
  upah: "Pasal 8 — Pengupahan", jam_kerja: "Pasal 9 — Waktu kerja", seragam: "Pasal 10 — Pakaian dinas", penutup: "Pasal 11 — Penutup" };
async function periksaBerkas(berkas) {
  const form = $("#formAturan"), keluar = $("#hasilPeriksa"), galat = $(".galat", form);
  galat.textContent = "";
  if (!berkas || !/\.docx$/i.test(berkas.name)) { galat.textContent = "Pilih file Word berekstensi .docx."; return; }
  keluar.innerHTML = '<p class="sub">Membaca file…</p>';
  try {
    const bagian = form.dataset.bagian;
    const [fileIsi, templat] = await Promise.all([bacaPkwt(berkas), rpc("mf_pkwt_ambil", { p_lokasi_id: 0, p_bagian: bagian })]);
    if (!Object.keys(fileIsi.pasal).length) throw new Error("Pasal tidak ditemukan di file. Pastikan judulnya berbentuk \"PASAL 1\" dan seterusnya.");
    const klien = fileIsi.klien || form.elements.klien.value, jabatan = fileIsi.jabatan;
    const ganti = t => { let x = t; for (const [nilai, kode] of [[klien, "{KLIEN}"], [jabatan, "{JABATAN}"]]) if (nilai && nilai.length > 2) x = x.split(nilai).join(kode); return x; };
    const hitungGaji = /gaji pokok/i;
    const nilai = {}, hasil = []; let gaji = "";
    for (const kunci of URUTAN) {
      let baris = fileIsi.pasal[kunci];
      if (!baris) { hasil.push([kunci, "tidak", null]); continue; }
      baris = baris.map(ganti);
      let bandingTemplat = kunci === "jangka" ? templat.evaluasi : kunci === "upah" ? [templat.tunjangan, templat.thr].join("\n") : templat[kunci];
      if (kunci === "jangka") baris = baris.filter((b, i) => !(i === 0 && /berlaku terhitung/i.test(b)));
      if (kunci === "upah") {
        const g = baris.find(b => hitungGaji.test(b)), rp = g && /Rp\.?\s*[\d.]+(?:,-)?[^;.]*?(?:per bulan|\/\s*bulan)?/i.exec(g.replace(/\*\*/g, ""));
        if (rp) gaji = rp[0].trim();
        baris = baris.filter(b => !hitungGaji.test(b));
      }
      const banding = bandingkan(baris, bandingTemplat || "");
      const teks = banding.sama ? (bandingTemplat || "") : baris.join("\n");
      if (kunci === "jangka") nilai.evaluasi = teks;
      else if (kunci === "upah") { nilai.tunjangan = ""; nilai.thr = teks; }
      else nilai[kunci] = teks;
      hasil.push([kunci, banding.sama ? "sama" : "beda", banding]);
    }
    if (nilai.thr !== undefined && !fileIsi.pasal.upah) delete nilai.thr;
    for (const [k, v] of Object.entries(nilai)) if (form.elements[k]) form.elements[k].value = v;
    if (gaji && form.elements.gaji) form.elements.gaji.value = gaji;
    const jmlSama = hasil.filter(h => h[1] === "sama").length, jmlBeda = hasil.filter(h => h[1] === "beda").length;
    const khas = [klien && ["Nama klien", klien], jabatan && ["Jabatan", jabatan], gaji && ["Gaji pokok", gaji]].filter(Boolean);
    const rpLain = Object.entries(fileIsi.pasal).filter(([k]) => k !== "upah").flatMap(([k, b]) => b.filter(x => /Rp\.?\s*\d/.test(x)).map(x => [LABEL_PASAL[k], x.replace(/\*\*/g, "").replace(/^[\s-]+/, "")]));
    keluar.innerHTML = `<div class="periksa">
      <b>Hasil pemeriksaan “${aman(berkas.name)}”</b>
      <p class="sub">${jmlSama} pasal sama dengan templat · ${jmlBeda} pasal berbeda (sudah diisi dari file, mohon diperiksa)${hasil.some(h => h[1] === "tidak") ? " · " + hasil.filter(h => h[1] === "tidak").length + " pasal tidak ada di file (dibiarkan)" : ""}.</p>
      ${khas.length ? `<div class="khas"><b>Data khas dokumen ini — pastikan sesuai:</b>${khas.map(([a, b]) => `<span>${aman(a)}: <i>${aman(b)}</i></span>`).join("")}</div>` : ""}
      ${rpLain.length ? `<div class="khas"><b>Nominal di pasal lain — periksa:</b>${rpLain.map(([a, b]) => `<span>${aman(a)}: <i>${aman(b)}</i></span>`).join("")}</div>` : ""}
      <ul>${hasil.map(([k, st, b]) => `<li class="${st}"><span class="tanda">${st === "sama" ? "✓ Sama dengan templat" : st === "beda" ? "⚠ Berbeda" : "– Tidak ada di file"}</span> ${aman(LABEL_PASAL[k])}
        ${st === "beda" ? `<details><summary>${b.baru.length} baris baru atau berubah${b.hilang ? `, ${b.hilang} baris templat tidak ada di file` : ""}</summary><ol>${b.baru.slice(0, 12).map(x => `<li>${aman(x.replace(/\*\*/g, ""))}</li>`).join("")}${b.baru.length > 12 ? `<li>… ${b.baru.length - 12} baris lain</li>` : ""}</ol></details>` : ""}</li>`).join("")}</ul>
      <p class="sub">Form di bawah sudah terisi. Periksa pasal bertanda ⚠, lalu klik Simpan.</p></div>`;
  } catch (e) { keluar.innerHTML = ""; galat.textContent = e.message; }
}

async function simpanAturan(form) {
  const tombol = $(".btn.utama", form);
  tombol.disabled = true;
  await ubah("mf_pkwt_simpan", { p_lokasi_id: idLokasi, p_bagian: form.dataset.bagian, // Hanya kolom yang diubah yang disimpan, supaya pasal lain tetap mengikuti templat.
    p_isi: Object.fromEntries([...form.querySelectorAll("input[name], textarea[name]")].filter(el => el.value !== el.defaultValue).map(el => [el.name, el.value])) });
  tombol.disabled = false;
}

const unduh = (nama, isi) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([isi]));
  a.download = namaAman(nama);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
const namaAman = n => n.replace(/[\\/:*?"<>|]+/g, "-");

// Rekap isian ke Excel: karyawan yang dicentang, atau semuanya bila tidak ada yang dicentang.
function unduhRekap() {
  if (!data) return;
  const orang = data.isian.filter(i => !dipilih.size || dipilih.has(i.id));
  if (!orang.length) return pesan("Belum ada isian untuk diunduh.");
  pesan("");
  const tgl = t => t ? String(t).split("-").reverse().join("-") : "";
  const kolom = KOLOM.filter(([k]) => k !== "divisi" || data.divisi);
  const baris = [["No", ...kolom.map(k => k[1]), "Dikirim", "Diubah", "Catatan"],
    ...orang.map((i, n) => [n + 1, ...kolom.map(([k]) => k === "tgl_lahir" ? tgl(i[k]) : i[k] ?? ""),
      tanggal(i.dibuat), i.diubah ? tanggal(i.diubah) : "", i.uji ? "UJI" : ""])];
  // Jumlah per ukuran untuk pesanan seragam; isian uji tidak dihitung.
  const ukuran = [["Jenis", "Ukuran", "Jumlah"]];
  for (const [kunci, label, pilihan] of KOLOM.filter(([k]) => ["baju", "celana", "sepatu"].includes(k))) {
    for (const u of pilihan) {
      const n = orang.filter(i => !i.uji && i[kunci] === u).length;
      if (n) ukuran.push([label, u, n]);
    }
  }
  const lebar = baris[0].map((_, c) => Math.min(45, Math.max(...baris.map(b => String(b[c]).length)) + 3));
  unduh(`Rekap Karyawan - ${data.nama} - ${new Date().toLocaleDateString("en-CA")}.xlsx`, buatXlsx([
    { nama: "Data karyawan", baris, lebar, saring: true },
    { nama: "Rekap ukuran", baris: ukuran, lebar: [18, 10, 10] },
  ]));
}

// File templat Word: diunggah sekali, dipakai semua lokasi.
async function formWord() {
  let ada;
  try { ada = await rpc("mf_word_daftar"); } catch (e) { return pesan(e.message); }
  buka(`
    <form id="formWord">
      <h3>Templat Word PKWT</h3>
      <p class="sub">Pilih semua file templat sekaligus (.docx). Bagian dikenali dari nama file; mengunggah lagi akan menggantikan.</p>
      <ul>${JENIS_WORD.map(([j, label]) => `<li>${ada[j] ? "✓" : "–"} <b>${label}</b> <small>${aman(ada[j] ?? "belum ada")}</small></li>`).join("")}</ul>
      <label class="btn utama">Pilih file<input type="file" id="berkasWord" accept=".docx" multiple hidden></label>
      <p class="galat" role="alert"></p>
      <div class="kaki"><button type="button" class="btn" data-aksi="tutup">Tutup</button></div>
    </form>`);
}

async function unggahWord(files) {
  const galat = $("#formWord .galat"), lewati = [];
  galat.textContent = "Mengunggah…";
  try {
    for (const file of files) {
      const jenis = (JENIS_WORD.find(([, , pola]) => pola.test(file.name)) || [])[0];
      if (!jenis || !/\.docx$/i.test(file.name)) { lewati.push(file.name); continue; }
      const isi = await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = gagal; r.readAsDataURL(file); });
      await rpc("mf_word_simpan", { p_jenis: jenis, p_nama: file.name, p_isi: isi });
    }
    await formWord();
    if (lewati.length) $("#formWord .galat").textContent = "Tidak dikenali dari namanya: " + lewati.join(", ");
  } catch (e) { galat.textContent = e.message; }
}

function formPkwt() {
  if (!dipilih.size) return pesan("Centang dulu karyawan yang mau dibuatkan PKWT.");
  pesan("");
  buka(`
    <form id="formPkwt">
      <h3>Buat PKWT (${dipilih.size} orang)</h3>
      <p class="sub">Isi surat mengikuti pengaturan di Aturan PKWT. Tanggal surat: hari ini.</p>
      <label>Lanjutkan dari nomor (opsional) <input name="awal" inputmode="numeric" pattern="[0-9]+" placeholder="otomatis"></label>
      <p class="sub" id="infoNomor">Nomor surat berurutan otomatis.</p>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Unduh Word</button>
      </div>
    </form>`);
  rpc("mf_pkwt_nomor_berikut", { p_tahun: new Date().getFullYear() }).then(n => {
    const info = $("#infoNomor");
    if (info) info.textContent = `Nomor surat berikutnya ${String(n).padStart(3, "0")}. Cetak ulang dengan tanggal mulai yang sama memakai nomor lama.`;
  }).catch(() => {});
}

// Kode lokasi untuk nomor surat: kata panjang dibuang huruf vokalnya (ATR BPN KENDAL -> ATRBPNKNDL).
const kodeLokasi = nama => String(nama).toUpperCase().replace(/\bKABUPATEN\b/g, "KAB").split(/[^A-Z0-9]+/)
  .map(k => k.length > 3 ? k[0] + k.slice(1).replace(/[AIUEO]/g, "") : k).join("");

const tgl = (s, pilihan = { day: "2-digit", month: "long", year: "numeric" }) =>
  s ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", pilihan) : "";

async function buatPkwt(form) {
  const galat = t => { $(".galat", form).textContent = t; };
  const f = Object.fromEntries(new FormData(form));
  const surat = new Date().toLocaleDateString("en-CA");
  const orang = data.isian.filter(i => dipilih.has(i.id));
  const belumLengkap = orang.filter(i => !i.tempat_lahir || !i.tgl_lahir).map(i => i.nama);
  if (belumLengkap.length) return galat("Tempat/tanggal lahir belum diisi: " + belumLengkap.join(", "));
  const tombol = $(".btn.utama", form);
  tombol.disabled = true;
  try {
    const aturan = {}, kurang = [];
    for (const k of new Set(orang.map(kunciPkwt))) {
      aturan[k] = await ambilAturan(k);
      const kosong = WAJIB_PKWT.filter(([x]) => !String(aturan[k][x] ?? "").trim()).map(([, label]) => label);
      if (kosong.length) kurang.push(`${namaKunci(k)}: ${kosong.join(", ")}`);
    }
    if (kurang.length) throw new Error("Aturan PKWT belum lengkap. " + kurang.join("; ") + ". Klik Atur.");
    const res = await fetch("img/logo.png");
    const logo = new Uint8Array(await res.arrayBuffer());
    const templat = {};
    for (const jenis of new Set(orang.map(i => jenisWord(kunciPkwt(i))).filter(Boolean))) {
      const t = await rpc("mf_word_ambil", { p_jenis: jenis });
      if (!t) throw new Error(`Templat Word ${JENIS_WORD.find(x => x[0] === jenis)[1]} belum diunggah. Klik Templat Word.`);
      templat[jenis] = Uint8Array.from(atob(t), c => c.charCodeAt(0));
    }
    // Nomor diminta per tanggal mulai kontrak (bisa beda antar bagian kerja).
    const nomorSurat = {};
    for (const mulai of new Set(orang.map(i => aturan[kunciPkwt(i)].mulai))) {
      Object.assign(nomorSurat, await rpc("mf_pkwt_nomor", {
        p_lokasi_id: idLokasi, p_surat: surat, p_mulai: mulai, p_awal: f.awal ? Number(f.awal) : null,
        p_daftar: orang.filter(i => aturan[kunciPkwt(i)].mulai === mulai)
          .map(i => ({ id: i.id, kode: String(aturan[kunciPkwt(i)].kode ?? "").trim() || kodeLokasi(data.nama) })),
      }));
    }
    const hasil = [];
    for (const i of orang) {
      const nomor = nomorSurat[i.id], atur = aturan[kunciPkwt(i)];
      const siap = susunPkwt(atur), jenis = jenisWord(kunciPkwt(i));
      const orangnya = {
        jabatanData: /^KEAMANAN/.test(i.bagian) && i.jabatan ? i.jabatan + (i.penempatan ? ` (${i.penempatan})` : "") : siap.jabatan,
        nomor, hari: tgl(surat, { weekday: "long" }), tanggal: tgl(surat, { day: "2-digit" }),
        bulan: tgl(surat, { month: "long" }), tahun: surat.slice(0, 4), tanggalSurat: tgl(surat),
        nama: i.nama, nik: i.nik, tempatLahir: i.tempat_lahir, tanggalLahir: tgl(i.tgl_lahir), kelamin: i.kelamin,
        alamat: i.alamat, mulai: tgl(atur.mulai), selesai: tgl(atur.selesai),
      };
      // Bagian tanpa templat Word memakai susunan bawaan aplikasi.
      const isi = jenis ? await isiTemplatWord(templat[jenis].slice(), siap, orangnya) : buatPkwtDocx(siap, orangnya, logo);
      hasil.push({ nama: namaAman(`PKWT ${nomor.split("/")[0]} ${i.nama}.docx`), data: isi });
    }
    if (hasil.length === 1) unduh(hasil[0].nama, hasil[0].data);
    else unduh(`PKWT ${data.nama}.zip`, buatZip(hasil));
    dialog.close();
  } catch (e) { galat(e.message); }
  tombol.disabled = false;
}

document.addEventListener("dragover", e => { if (e.target.closest?.("#zonaFile")) { e.preventDefault(); e.target.closest("#zonaFile").classList.add("atas"); } });
document.addEventListener("dragleave", e => e.target.closest?.("#zonaFile")?.classList.remove("atas"));
document.addEventListener("drop", e => {
  const z = e.target.closest?.("#zonaFile"); if (!z) return;
  e.preventDefault(); z.classList.remove("atas"); periksaBerkas(e.dataTransfer.files[0]);
});
document.addEventListener("change", e => {
  if (e.target.dataset?.berkas) {
    const jenis = e.target.dataset.berkas, file = e.target.files[0]; e.target.value = "";
    if (file) ubahBerkas(async folder => {
      const blob = await siapkanBerkas(file), lama = (await daftarBerkas(folder))[jenis];
      if (lama) await hapusBerkas(folder, lama); // jenis yang sama hanya satu berkas (bisa beda format)
      await unggahBerkas(folder, jenis, blob, true);
    });
    return;
  }
  if (e.target.id === "berkasWord") { unggahWord([...e.target.files]); e.target.value = ""; return; }
  if (e.target.id === "berkasPkwt") { periksaBerkas(e.target.files[0]); e.target.value = ""; }
  else if (e.target.id === "salinSederhana") { if (e.target.value) salinSederhana(e.target.value); }
  else if (e.target.id === "salinDari") { if (e.target.value) salinAturan(e.target.value); }
  else if (e.target.id === "templat") { if (e.target.value) muatTemplat(e.target.value); }
  else if (e.target.id === "semua") {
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
