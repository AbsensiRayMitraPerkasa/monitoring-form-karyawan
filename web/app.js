// Mode contoh: data awal dari data/lokasi.js, perubahan disimpan di localStorage.
const KUNCI = "monitoring-lokasi-v1";
const KATEGORI = ["KEAMANAN", "KEBERSIHAN", "PENGEMUDI", "ADMINISTRASI", "PRODUKSI",
  "PRAMUBAKTI", "SALES DAN MD", "GABUNGAN", "LAINNYA"];
const $ = (s, el = document) => el.querySelector(s);
const dialog = $("#dialog");

const awal = () => structuredClone(window.DATA_LOKASI || []).map(l => ({ ...l, aktif: true }));
function muat() {
  try { return JSON.parse(localStorage.getItem(KUNCI)) || awal(); }
  catch { return awal(); }
}
let lokasi = muat();
const simpan = () => localStorage.setItem(KUNCI, JSON.stringify(lokasi));

const aman = t => String(t).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const anggota = l => l.bagian.reduce((n, b) => n + b.jumlah, 0);
const angka = n => n.toLocaleString("id-ID");

function gambar() {
  const q = $("#cari").value.trim().toLowerCase();
  const kat = $("#kategori").value;
  const st = $("#keadaan").value;
  const tampil = lokasi
    .filter(l => l.nama.toLowerCase().includes(q))
    .filter(l => !kat || l.bagian.some(b => b.kategori === kat))
    .filter(l => !st || (st === "aktif") === l.aktif)
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

  const aktif = lokasi.filter(l => l.aktif);
  const total = aktif.reduce((n, l) => n + anggota(l), 0);
  $("#ringkas").innerHTML = [
    [aktif.length, "Lokasi aktif"], [total, "Total anggota"],
    [0, "Sudah mengisi"], [total, "Belum mengisi"],
  ].map(([n, t]) => `<div class="angka"><b>${angka(n)}</b><span>${t}</span></div>`).join("");

  $("#hasil").textContent = `Menampilkan ${angka(tampil.length)} dari ${angka(lokasi.length)} lokasi`;
  $("#daftar").innerHTML = tampil.map(l => `
    <li class="baris ${l.aktif ? "" : "mati"}" data-id="${l.id}">
      <div class="info">
        <span class="nama">${aman(l.nama)}</span>
        <span class="lencana ${l.aktif ? "" : "abu"}">${l.aktif ? "AKTIF" : "NONAKTIF"}</span>
        <span class="slug">${aman(slug(l.nama))}</span>
        <span class="rinci">${l.bagian.length} bagian · ${angka(anggota(l))} anggota · terisi 0 dari ${angka(anggota(l))}</span>
      </div>
      <div class="tombol">
        <button class="btn" data-aksi="isian">Lihat Isian</button>
        <button class="btn" data-aksi="link">Link Form</button>
        <button class="btn" data-aksi="edit">Edit</button>
        <button class="btn" data-aksi="status">${l.aktif ? "Nonaktifkan" : "Aktifkan"}</button>
        <button class="btn merah" data-aksi="hapus">Hapus</button>
      </div>
    </li>`).join("") || "<li class='hasil'>Tidak ada lokasi yang cocok.</li>";
}

function buka(isi) {
  dialog.innerHTML = isi;
  dialog.showModal();
}
const tutup = '<button type="button" class="btn" data-aksi="tutup">Tutup</button>';

const barisBagian = (b = { kategori: "KEAMANAN", bagian: "", jumlah: 1 }) => `
  <div class="bagian">
    <select aria-label="Kategori">${KATEGORI.map(k =>
      `<option ${k === b.kategori ? "selected" : ""}>${k}</option>`).join("")}</select>
    <input aria-label="Nama bagian" placeholder="Nama bagian" value="${aman(b.bagian)}" required>
    <input aria-label="Jumlah anggota" type="number" min="1" step="1" value="${b.jumlah}" required>
    <button type="button" class="btn merah" data-aksi="buang-bagian" aria-label="Buang bagian">×</button>
  </div>`;

function formLokasi(l) {
  buka(`
    <form id="form" data-id="${l ? l.id : ""}">
      <h3>${l ? "Edit Lokasi" : "Tambah Lokasi Baru"}</h3>
      <label>Nama lokasi <input name="nama" value="${l ? aman(l.nama) : ""}" required></label>
      <label>Bagian kerja dan jumlah anggota</label>
      <div id="bagian">${l ? l.bagian.map(barisBagian).join("") : barisBagian()}</div>
      <button type="button" class="btn" data-aksi="tambah-bagian">+ Tambah bagian</button>
      <p class="galat" role="alert"></p>
      <div class="kaki">
        <button type="button" class="btn" data-aksi="tutup">Batal</button>
        <button class="btn utama">Simpan</button>
      </div>
    </form>`);
}

dialog.addEventListener("submit", e => {
  e.preventDefault();
  const form = e.target;
  const id = Number(form.dataset.id) || Math.max(0, ...lokasi.map(l => l.id)) + 1;
  const nama = form.elements.nama.value.trim().replace(/\s+/g, " ");
  const bagian = [...form.querySelectorAll(".bagian")].map(el => {
    const [kategori, teks, jumlah] = el.querySelectorAll("select, input");
    return { kategori: kategori.value, bagian: teks.value.trim(), jumlah: Number(jumlah.value) };
  });
  const galat = t => { $(".galat", form).textContent = t; };
  if (!nama) return galat("Nama lokasi belum diisi.");
  if (lokasi.some(l => l.id !== id && l.nama.toLowerCase() === nama.toLowerCase()))
    return galat("Nama lokasi itu sudah ada.");
  if (!bagian.length) return galat("Minimal satu bagian kerja.");
  if (bagian.some(b => !b.bagian)) return galat("Nama bagian belum diisi.");
  if (new Set(bagian.map(b => b.bagian.toLowerCase())).size !== bagian.length)
    return galat("Ada nama bagian yang kembar.");

  const lama = lokasi.find(l => l.id === id);
  if (lama) Object.assign(lama, { nama, bagian });
  else lokasi.push({ id, nama, bagian, aktif: true });
  simpan();
  dialog.close();
  gambar();
});

document.addEventListener("click", e => {
  const tombol = e.target.closest("[data-aksi]");
  if (!tombol) return;
  const aksi = tombol.dataset.aksi;
  const id = Number(tombol.closest("[data-id]")?.dataset.id);
  const l = lokasi.find(x => x.id === id);

  if (aksi === "tambah") formLokasi();
  else if (aksi === "edit") formLokasi(l);
  else if (aksi === "tutup") dialog.close();
  else if (aksi === "tambah-bagian") $("#bagian", dialog).insertAdjacentHTML("beforeend", barisBagian());
  else if (aksi === "buang-bagian") tombol.closest(".bagian").remove();
  else if (aksi === "status") { l.aktif = !l.aktif; simpan(); gambar(); }
  else if (aksi === "hapus") buka(`
    <div data-id="${l.id}">
      <h3>Hapus lokasi?</h3>
      <p><b>${aman(l.nama)}</b> beserta ${l.bagian.length} bagian (${angka(anggota(l))} anggota) akan dihapus.</p>
      <div class="kaki">
        <button class="btn" data-aksi="tutup">Batal</button>
        <button class="btn merah isi" data-aksi="hapus-ya">Ya, hapus</button>
      </div>
    </div>`);
  else if (aksi === "hapus-ya") {
    lokasi = lokasi.filter(x => x.id !== id);
    simpan(); dialog.close(); gambar();
  }
  else if (aksi === "isian") buka(`
    <h3>${aman(l.nama)}</h3>
    <ul>${l.bagian.map(b => `<li>${aman(b.bagian)}: 0 dari ${angka(b.jumlah)} terisi</li>`).join("")}</ul>
    <div class="kaki">${tutup}</div>`);
  else if (aksi === "link") buka(`
    <h3>Link Form</h3>
    <p>Form untuk <b>${aman(l.nama)}</b> (contoh di laptop ini, belum bisa dibagikan ke karyawan):</p>
    <p class="slug">form.html?lokasi=${aman(slug(l.nama))}</p>
    <div class="kaki">${tutup}
      ${l.aktif ? `<a class="btn utama" target="_blank" href="form.html?lokasi=${slug(l.nama)}">Buka Form</a>` : ""}</div>`);
  else if (aksi === "keluar") buka(`
    <h3>Keluar</h3><p>Login belum dibuat pada tahap tampilan ini.</p>
    <div class="kaki">${tutup}</div>`);
  else if (aksi === "reset") {
    localStorage.removeItem(KUNCI);
    lokasi = awal(); gambar();
  }
});

$("#kategori").innerHTML = '<option value="">Semua kategori</option>' +
  KATEGORI.map(k => `<option>${k}</option>`).join("");
["#cari", "#kategori", "#keadaan"].forEach(s => $(s).addEventListener("input", gambar));
gambar();
