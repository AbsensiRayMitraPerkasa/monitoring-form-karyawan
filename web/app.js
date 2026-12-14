// Super admin: semua data dibaca dan diubah lewat fungsi di Supabase (khusus akun admin).
const KATEGORI = ["KEAMANAN", "KEBERSIHAN", "PENGEMUDI", "ADMINISTRASI", "PRODUKSI",
  "PRAMUBAKTI", "SALES DAN MD", "GABUNGAN", "LAINNYA"];
const $ = (s, el = document) => el.querySelector(s);
const dialog = $("#dialog");

let lokasi = [];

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
  const sudah = aktif.reduce((n, l) => n + l.terisi, 0);
  const belum = aktif.reduce((n, l) => n + Math.max(0, anggota(l) - l.terisi), 0);
  $("#ringkas").innerHTML = [
    [aktif.length, "Lokasi aktif"], [total, "Total anggota"],
    [sudah, "Sudah mengisi"], [belum, "Belum mengisi"],
  ].map(([n, t]) => `<div class="angka"><b>${angka(n)}</b><span>${t}</span></div>`).join("");

  $("#hasil").textContent = `Menampilkan ${angka(tampil.length)} dari ${angka(lokasi.length)} lokasi`;
  $("#daftar").innerHTML = tampil.map(l => `
    <li class="baris ${l.aktif ? "" : "mati"}" data-id="${l.id}">
      <div class="info">
        <span class="nama">${aman(l.nama)}</span>
        <span class="lencana ${l.aktif ? "" : "abu"}">${l.aktif ? "AKTIF" : "NONAKTIF"}</span>
        <span class="slug">${aman(slug(l.nama))}</span>
        <span class="rinci">${l.bagian.length} bagian · ${angka(anggota(l))} anggota · terisi ${angka(l.terisi)} dari ${angka(anggota(l))}</span>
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

function pesan(teks) {
  $("#pesan").textContent = teks;
  $("#pesan").hidden = !teks;
}

function layar(sudahMasuk) {
  $("#layarMasuk").hidden = sudahMasuk;
  $("#aplikasi").hidden = !sudahMasuk;
}

async function muat() {
  try {
    lokasi = await rpc("mf_daftar_lokasi");
    pesan("");
    layar(true);
    gambar();
  } catch (e) {
    if (e.status === 401 || e.status === 403) {
      await keluar();
      dialog.close();
      lokasi = [];
      layar(false);
      $("#galatMasuk").textContent = sesiPernahAda ? e.message : "";
    } else {
      layar(true);
      pesan(e.message);
    }
  }
}

// Menjalankan perubahan di database lalu memuat ulang daftar.
async function ubah(nama, isi) {
  try {
    await rpc(nama, isi);
  } catch (e) {
    const tempat = dialog.open && $(".galat", dialog);
    if (tempat) tempat.textContent = e.message;
    else pesan(e.message);
    return;
  }
  dialog.close();
  await muat();
}

let sesiPernahAda = Boolean(sesi());

$("#formMasuk").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  const tombol = $("button", form);
  tombol.disabled = true;
  $("#galatMasuk").textContent = "";
  try {
    await masuk(form.elements.email.value.trim(), form.elements.sandi.value);
    sesiPernahAda = true;
    form.reset();
    await muat();
  } catch (err) {
    $("#galatMasuk").textContent = err.kode === "invalid_credentials"
      ? "Email atau kata sandi salah." : err.message;
  }
  tombol.disabled = false;
});

dialog.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  const id = Number(form.dataset.id) || null;
  const nama = form.elements.nama.value.trim().replace(/\s+/g, " ");
  const bagian = [...form.querySelectorAll(".bagian")].map(el => {
    const [kategori, teks, jumlah] = el.querySelectorAll("select, input");
    return { kategori: kategori.value, bagian: teks.value.trim(), jumlah: Number(jumlah.value) };
  });
  const galat = t => { $(".galat", form).textContent = t; };
  if (!nama) return galat("Nama lokasi belum diisi.");
  if (!bagian.length) return galat("Minimal satu bagian kerja.");
  if (bagian.some(b => !b.bagian)) return galat("Nama bagian belum diisi.");
  if (new Set(bagian.map(b => b.bagian.toLowerCase())).size !== bagian.length)
    return galat("Ada nama bagian yang kembar.");
  const simpan = $(".btn.utama", form);
  simpan.disabled = true;
  await ubah("mf_simpan_lokasi", { p_id: id, p_nama: nama, p_bagian: bagian });
  simpan.disabled = false;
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
  else if (aksi === "status") ubah("mf_status_lokasi", { p_id: l.id, p_aktif: !l.aktif });
  else if (aksi === "hapus") buka(`
    <div data-id="${l.id}">
      <h3>Hapus lokasi?</h3>
      <p class="galat" role="alert"></p>
      <p><b>${aman(l.nama)}</b> beserta ${l.bagian.length} bagian (${angka(anggota(l))} anggota) akan dihapus.</p>
      <div class="kaki">
        <button class="btn" data-aksi="tutup">Batal</button>
        <button class="btn merah isi" data-aksi="hapus-ya">Ya, hapus</button>
      </div>
    </div>`);
  else if (aksi === "hapus-ya") ubah("mf_hapus_lokasi", { p_id: id });
  else if (aksi === "isian") location.href = "isian.html?lokasi=" + l.id;
  else if (aksi === "link") {
    const alamat = new URL("form.html?k=" + l.kode, location.href).href;
    buka(`
      <h3>Link Form</h3>
      <p>Form untuk <b>${aman(l.nama)}</b>. Foto belum disimpan, jadi jangan dibagikan dulu.</p>
      <p class="slug">${aman(alamat)}</p>
      <div class="kaki">${tutup}
        ${l.aktif ? `<button class="btn" data-aksi="salin" data-alamat="${aman(alamat)}">Salin</button>
        <a class="btn utama" target="_blank" href="${aman(alamat)}">Buka Form</a>` : ""}</div>`);
  }
  else if (aksi === "salin") navigator.clipboard.writeText(tombol.dataset.alamat).then(() => { tombol.textContent = "Tersalin"; });
  else if (aksi === "keluar") keluar().then(() => {
    sesiPernahAda = false; lokasi = []; $("#daftar").innerHTML = ""; $("#galatMasuk").textContent = ""; layar(false);
  });
});

$("#kategori").innerHTML = '<option value="">Semua kategori</option>' +
  KATEGORI.map(k => `<option>${k}</option>`).join("");
["#cari", "#kategori", "#keadaan"].forEach(s => $(s).addEventListener("input", gambar));
if (sesi()) muat(); else layar(false);
