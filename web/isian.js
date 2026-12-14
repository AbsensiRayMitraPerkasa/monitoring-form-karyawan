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
      : `<input name="${kunci}" value="${aman(nilai)}" ${wajib}>`;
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
    data = await rpc("mf_daftar_isian", { p_lokasi_id: idLokasi });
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

  if (aksi === "edit") formIsian(i);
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

$("#cari").addEventListener("input", () => data && gambar());
if (sesi()) muat(); else location.replace("index.html");
