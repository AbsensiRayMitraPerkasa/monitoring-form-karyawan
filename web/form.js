// Data isian dikirim ke Supabase; foto dan dokumen diunggah ke penyimpanan privat setelah data tersimpan.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const kode = new URLSearchParams(location.search).get("k");
const BACA = new URLSearchParams(location.search).has("baca"); // mode baca: lihat seluruh form tanpa mengisi
let lokasi = null;
const form = $("#isian");
let divisi = null; // hanya lokasi yang punya daftar divisi
const bagianHal = $$("section", form);
let hal = 0;
const foto = {}; // nama isian -> Blob hasil pengecilan

$$("fieldset.pilih[data-pilihan]").forEach(f => {
  for (const v of f.dataset.pilihan.split(",")) {
    f.insertAdjacentHTML("beforeend",
      `<label><input type="radio" name="${f.dataset.nama}" value="${v}" required><span>${v}</span></label>`);
  }
});
// Sub bagian: security dan cleaning service punya jabatan; anggota security punya penempatan.
const SECURITY = "KEAMANAN (SECURITY)";
const JABATAN = {
  [SECURITY]: ["CHIEF", "KOMANDAN REGU", "WAKIL KOMANDAN REGU", "ANGGOTA"],
  "KEBERSIHAN (CLEANING SERVICE)": ["KOORDINATOR", "ANGGOTA"],
};
function pilihanSub(kotak, nama, daftar) {
  $$("label", kotak).forEach(l => l.remove());
  for (const v of daftar) {
    kotak.insertAdjacentHTML("beforeend", `<label><input type="radio" name="${nama}" value="${v}" required><span>${v}</span></label>`);
  }
  if (BACA) $$("input", kotak).forEach(el => { el.disabled = true; });
  kotak.hidden = !daftar.length;
}
function aturSub(nama) {
  const bagian = form.elements.bagian.value;
  if (nama === "bagian") pilihanSub($("#kotakJabatan"), "jabatan", JABATAN[bagian] || []);
  const anggota = bagian === SECURITY && $('input[name="jabatan"]:checked', form)?.value === "ANGGOTA";
  pilihanSub($("#kotakPenempatan"), "penempatan", anggota ? ["SEKPRI", "SEKWAN", "PKD"] : []);
}
// Isian satpam hanya yang dicentang admin untuk lokasi ini.
function aturSatpam(bagian) {
  const minta = jenisDiminta(bagian, lokasi?.diminta);
  let ada = false;
  $$("#kotakSatpam input").forEach(el => {
    const tampil = minta.includes(el.name);
    el.closest("label").hidden = !tampil;
    if (!tampil) { el.value = ""; delete foto[el.name]; }
    ada ||= tampil;
  });
  $("#kotakSatpam").hidden = !ada;
}
// Masa kontrak baru wajib setelah bagian PRODUKSI dipilih.
$$("#kotakKontrak input").forEach(el => { el.required = false; });

async function kecilkan(file) {
  const gambar = await createImageBitmap(file);
  const skala = Math.min(1, 1600 / Math.max(gambar.width, gambar.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  const k = kanvas.getContext("2d");
  k.fillStyle = "#fff";
  k.fillRect(0, 0, kanvas.width, kanvas.height);
  k.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  return new Promise(ok => kanvas.toBlob(ok, "image/jpeg", 0.8));
}

let sedangProses = 0;
$$('input[type="file"]').forEach(input => input.addEventListener("change", async () => {
  delete foto[input.name];
  const file = input.files[0];
  if (!file) return;
  sedangProses++;
  try {
    foto[input.name] = await siapkanBerkas(file);
    $("#galat").textContent = "";
  } catch (err) {
    input.value = "";
    $("#galat").textContent = err.message === "besar" ? "File terlalu besar (maksimal 5 MB)." : "File itu tidak bisa dibaca. Pilih PDF, JPG, atau PNG.";
  }
  sedangProses--;
}));

// Huruf bergaya dari keyboard HP (𝙗𝙚𝙜𝙞𝙣𝙞) dan petik melengkung dijadikan huruf biasa.
function rapikan(teks) {
  return teks.normalize("NFKC").replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim();
}

// Mengembalikan pesan untuk isian pertama yang salah, atau "" bila semua benar.
// Pesan menyebut nama isiannya dan layar digulir ke sana.
function periksa(section) {
  let pesan = "";
  for (const el of $$("input, select, textarea", section)) {
    if (el.type !== "file" && el.type !== "radio" && el.type !== "checkbox") {
      el.value = el.hasAttribute("data-angka") ? rapikan(el.value).replace(/[\s.+-]/g, "") : rapikan(el.value);
      if (KOLOM_KAPITAL.includes(el.name)) el.value = el.value.toUpperCase();
    }
    const nama = el.closest("fieldset")?.querySelector("legend").textContent
      || el.closest("label").firstChild.textContent.trim();
    let salah = "";
    if (!el.validity.valid || (el.required && el.value === "")) salah = `${nama}: belum diisi.`;
    if (el.value && el.dataset.pola && !new RegExp(el.dataset.pola).test(el.value)) salah = `${nama}: ${el.dataset.pesan}`;
    if (salah && el.type === "checkbox") salah = "Centang pernyataan di atas sebelum mengirim.";
    el.setAttribute("aria-invalid", salah ? "true" : "false");
    if (salah && !pesan) {
      pesan = salah;
      el.closest("fieldset, label").scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  return pesan;
}

// Daftar [judul, isi] untuk tabel periksa dan tampilan "data saya".
function barisData(namaLokasi, nilai) {
  return [["Lokasi", namaLokasi], ["Bagian kerja", nilai("bagian")], ...(nilai("jabatan") ? [["Sub bagian", nilai("jabatan")]] : []), ...(nilai("penempatan") ? [["Penempatan", nilai("penempatan")]] : []), ...(nilai("divisi") ? [["Divisi produksi", nilai("divisi")]] : []), ...(nilai("kontrak") ? [["Masa kontrak", nilai("kontrak")]] : []), ["Nama lengkap", nilai("nama")], ["Tempat, tanggal lahir", [nilai("tempat_lahir"), nilai("tgl_lahir").split("-").reverse().join("-")].filter(Boolean).join(", ")],
    ["Jenis kelamin", nilai("kelamin")], ["Status pernikahan", nilai("nikah")], ["Agama", nilai("agama")],
    ["Alamat", nilai("alamat")], ["Nomor HP", nilai("hp")], ["Email", nilai("email")], ["NIK", nilai("nik")],
    ["Nomor KK", nilai("kk")], ["Nama ibu kandung", nilai("ibu")], ...(nilai("punyarek") === "Punya rekening"
      ? [["Bank", nilai("bank")], ["Nomor rekening", nilai("rekening")], ["Pemilik rekening", nilai("pemilik")]]
      : [["Rekening bank", "Belum punya"]]),
    ["Ukuran baju", nilai("baju")], ["Ukuran celana", nilai("celana")], ["Ukuran sepatu", nilai("sepatu")]];
}
function isiTabel(tabel, baris) {
  tabel.textContent = "";
  for (const [a, b] of baris) {
    const tr = tabel.insertRow();
    tr.insertCell().textContent = a;
    tr.insertCell().textContent = b || "Belum diisi";
  }
}

function ringkas() {
  isiTabel($("#ringkasan"), barisData(lokasi.nama, n => form.elements[n]?.value ?? ""));
  $("#pratinjau").textContent = "";
  for (const [kunci, judul] of JENIS_BERKAS) {
    if (!foto[kunci]) continue;
    const gbr = document.createElement("figure");
    if (foto[kunci].type === "application/pdf") {
      gbr.append(`${judul} (PDF) · ${Math.round(foto[kunci].size / 1024)} KB`);
      $("#pratinjau").append(gbr);
      continue;
    }
    const img = new Image();
    img.src = URL.createObjectURL(foto[kunci]);
    img.alt = judul;
    gbr.append(img, `${judul} · ${Math.round(foto[kunci].size / 1024)} KB`);
    $("#pratinjau").append(gbr);
  }
}

function tampil() {
  bagianHal.forEach((s, i) => { s.hidden = i !== hal; });
  $$("#langkah i").forEach((el, i) => el.classList.toggle("on", i <= hal));
  $("#kembali").hidden = hal === 0;
  const akhir = hal === bagianHal.length - 1;
  $("#lanjut").textContent = akhir ? "Kirim" : "Lanjut";
  if (akhir) ringkas();
  $("#galat").textContent = "";
  window.scrollTo(0, 0);
}

// NIK yang sudah terdaftar ditolak di langkah pertama.
async function nikTerpakai() {
  $("#lanjut").disabled = true;
  try {
    if (!await rpc("mf_nik_terpakai", { p_nik: form.elements.nik.value })) return "";
    form.elements.nik.setAttribute("aria-invalid", "true");
    return "NIK ini sudah terdaftar. Hubungi admin untuk informasi lebih lanjut.";
  } catch (e) {
    return e.message;
  } finally {
    $("#lanjut").disabled = false;
  }
}

let memeriksa = false;
form.addEventListener("submit", async e => {
  e.preventDefault();
  if (BACA || memeriksa) return;
  if (sedangProses) { $("#galat").textContent = "Foto masih diproses, tunggu sebentar."; return; }
  const pesan = periksa(bagianHal[hal]);
  if (pesan) { $("#galat").textContent = pesan; return; }
  if (hal < bagianHal.length - 1) {
    if (!ubahToken && bagianHal[hal].contains(form.elements.nik)) {
      memeriksa = true;
      const ganda = await nikTerpakai();
      memeriksa = false;
      if (ganda) { $("#galat").textContent = ganda; return; }
    }
    hal++; tampil(); return;
  }
  const data = Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === "string"));
  $("#lanjut").disabled = true;
  let folder;
  try {
    if (ubahToken) folder = await rpc("mf_ubah_isian_saya", { p_token: ubahToken, p_data: data });
    else {
      const token = bacaSimpan()?.token || buatToken();
      tulisSimpan({ token }); // disimpan dulu: bila jawaban server hilang, data tetap bisa dibuka
      folder = await rpc("mf_kirim_isian", { p_kode: kode, p_data: { ...data, token } });
    }
  } catch (err) {
    $("#galat").textContent = err.message;
    $("#lanjut").disabled = false;
    return;
  }
  // Data sudah tersimpan; berkas menyusul. Yang gagal dilaporkan ke karyawan agar menghubungi admin.
  $("#lanjut").textContent = "Mengunggah berkas…";
  const gagal = await unggahSemua(folder);
  $("#gagalBerkas").hidden = !gagal.length;
  $("#gagalBerkas b").textContent = gagal.join(", ");
  form.hidden = true;
  form.reset();
  $("#selesai").hidden = false;
});
$("#kembali").addEventListener("click", () => { hal--; tampil(); });

async function unggahSemua(folder) {
  const gagal = [];
  for (const [jenis, blob] of Object.entries(foto)) {
    let ok = false;
    for (let coba = 0; coba < 3 && !ok; coba++) {
      try { await unggahBerkas(folder, ubahToken ? `${jenis}-${Date.now()}` : jenis, blob); ok = true; } catch (e) { if (e.status === 400 || e.status === 403) break; }
    }
    if (!ok) gagal.push(NAMA_BERKAS[jenis]);
  }
  return gagal;
}

const zoom = $("#zoom");
$$(".gbr").forEach(g => g.addEventListener("click", () => { $("img", zoom).src = g.src; zoom.showModal(); }));
zoom.addEventListener("click", () => zoom.close());

form.addEventListener("change", e => {
  if (e.target.name === "punyarek") {
    const punya = e.target.value === "Punya rekening";
    $("#kotakRek").hidden = !punya;
    $("#tanpaRek").hidden = punya;
    $("#galat").textContent = "";
    $$("#kotakRek input").forEach(el => {
      el.required = punya;
      if (!punya) el.value = "";
    });
    return;
  }
  if (e.target.name === "jabatan") return aturSub("jabatan");
  if (e.target.name !== "bagian") return;
  aturSub("bagian");
  aturSatpam(e.target.value);
  const produksi = e.target.value === "PRODUKSI";
  $("#kotakKontrak").hidden = !produksi;
  $$("#kotakKontrak input").forEach(el => {
    el.required = produksi;
    if (!produksi) el.checked = false;
  });
  const pilih = form.elements.divisi;
  const perlu = Boolean(divisi) && e.target.value === "PRODUKSI";
  $("#kotakDivisi").hidden = !perlu;
  pilih.required = perlu;
  if (!perlu) pilih.value = "";
});

// ---------- Satu HP satu orang ----------
// HP ini menyimpan token acak miliknya dan salinan datanya (localStorage).
const SIMPAN = "mf-isian";
let ubahToken = null; // terisi saat mode Edit data
const bacaSimpan = () => { try { return JSON.parse(localStorage.getItem(SIMPAN)); } catch { return null; } };
const tulisSimpan = s => { try { localStorage.setItem(SIMPAN, JSON.stringify(s)); } catch {} };
const buatToken = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g,
  c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const lengkapi = d => ({ ...d, punyarek: d.bank ? "Punya rekening" : "Belum punya rekening" });

function tampilSaya(token, saya, tersambung) {
  const d = lengkapi(saya.data);
  $("#namaLokasi").textContent = saya.lokasi;
  isiTabel($("#dataSaya"), barisData(saya.lokasi, n => d[n] ?? ""));
  const minta = jenisDiminta(d.bagian, saya.diminta);
  isiTabel($("#berkasSaya"), berkasUntuk(d.bagian, saya.diminta, saya.berkas).filter(([j]) => !minta.includes(j))
    .map(([j, label]) => [label, saya.berkas.includes(j) ? "Sudah diunggah" : "Belum diunggah"]));
  $("#kotakDiminta").hidden = !minta.length || !tersambung;
  gambarCeklis(token, saya, minta);
  $("#luring").hidden = tersambung;
  $("#ubahData").hidden = !tersambung;
  $("#ubahData").onclick = () => mulaiUbah(token, saya);
  $("#saya").hidden = false;
}

// Checklist susulan: unggah kelengkapan tanpa mengisi ulang form.
function gambarCeklis(token, saya, minta) {
  $("#ceklis").innerHTML = minta.map(j => {
    const ada = saya.berkas.includes(j);
    return `<li class="${ada ? "ada" : ""}"><span class="tanda">${ada ? "✓" : ""}</span><span class="bn">${NAMA_BERKAS[j]}<small>${ada ? "Sudah diunggah" : "Belum diunggah"}</small></span>
      <label class="btn">${ada ? "Ganti" : "Unggah"}<input type="file" hidden accept="application/pdf,image/*" data-jenis="${j}"></label></li>`;
  }).join("");
  $$("#ceklis input").forEach(input => input.addEventListener("change", async () => {
    const file = input.files[0], jenis = input.dataset.jenis;
    if (!file) return;
    const galat = $("#galatDiminta");
    galat.textContent = "";
    $$("#ceklis input").forEach(el => { el.disabled = true; });
    $("small", input.closest("li")).textContent = "Mengunggah…";
    try {
      const blob = await siapkanBerkas(file);
      const folder = await rpc("mf_buka_unggah", { p_token: token });
      await unggahBerkas(folder, `${jenis}-${Date.now()}`, blob);
      if (!saya.berkas.includes(jenis)) saya.berkas.push(jenis);
      tulisSimpan({ token, saya });
    } catch (e) {
      galat.textContent = `${NAMA_BERKAS[jenis]}: ` + (e.message === "besar" ? "file terlalu besar (maksimal 5 MB)." : e.message);
    }
    gambarCeklis(token, saya, minta);
  }));
}

function mulaiUbah(token, saya) {
  ubahToken = token;
  lokasi = { nama: saya.lokasi, divisi: saya.divisi_pilihan, diminta: saya.diminta };
  const d = lengkapi(saya.data);
  siapkanDivisi();
  // Urutan penting: pilihan bagian dan rekening memunculkan isian lanjutannya.
  for (const n of ["bagian", "jabatan", "penempatan", "kontrak", "kelamin", "nikah", "agama", "punyarek", "baju", "celana", "sepatu"]) {
    const r = $$(`input[name="${n}"]`, form).find(x => x.value === d[n]);
    if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  for (const n of ["divisi", "nama", "tempat_lahir", "tgl_lahir", "alamat", "hp", "email", "nik", "kk", "ibu", "bank", "rekening", "pemilik"]) {
    form.elements[n].value = d[n] ?? "";
  }
  form.elements.nik.readOnly = true;
  $("#nikTetap").hidden = false;
  for (const input of $$('input[type="file"]', form)) {
    input.required = false;
    input.insertAdjacentHTML("afterend", `<small class="sub">${saya.berkas.includes(input.name)
      ? "Sudah diunggah. Pilih file hanya bila ingin mengganti." : "Belum diunggah."}</small>`);
  }
  $("#saya").hidden = true;
  $("#batalUbah").hidden = false;
  mulaiForm();
}

function siapkanDivisi() {
  divisi = lokasi.divisi;
  const pilih = form.elements.divisi;
  if (!divisi || pilih.options.length) return;
  pilih.add(new Option("Pilih divisi…", ""));
  divisi.forEach(d => pilih.add(new Option(d, d)));
}

function mulaiForm() {
  $("#langkah").innerHTML = "<i></i>".repeat(bagianHal.length);
  form.hidden = false;
  tampil();
}

$("#batalUbah").addEventListener("click", () => location.reload());
$("#lihatSaya").addEventListener("click", () => location.reload());

async function mulai() {
  const simpan = BACA ? null : bacaSimpan(); // mode baca tidak menyentuh data di HP
  if (simpan?.token) {
    try {
      const saya = await rpc("mf_isian_saya", { p_token: simpan.token });
      if (saya) { tulisSimpan({ token: simpan.token, saya }); return tampilSaya(simpan.token, saya, true); }
      localStorage.removeItem(SIMPAN); // isiannya sudah dihapus admin
    } catch {
      if (simpan.saya) return tampilSaya(simpan.token, simpan.saya, false);
    }
  }
  try {
    lokasi = kode ? await kirim("/rest/v1/rpc/mf_form", { p_kode: kode }) : null;
  } catch (e) {
    $("#takAda").textContent = e.message;
  }
  if (!lokasi) { $("#takAda").hidden = false; return; }
  $("#namaLokasi").textContent = lokasi.nama;
  siapkanDivisi();
  mulaiForm();
  if (BACA) modeBaca();
}
// Semua halaman tampil berurutan dan isian dikunci. Bagian kerja tetap bisa dipilih untuk melihat variasinya.
function modeBaca() {
  document.body.classList.add("baca");
  form.insertAdjacentHTML("beforebegin", '<p class="pitaBaca">MODE BACA: hanya untuk melihat, tidak ada data yang disimpan. Pilih Bagian kerja untuk melihat isian tiap bagian.</p>');
  bagianHal.forEach((s, i) => {
    s.hidden = false;
    s.insertAdjacentHTML("afterbegin", `<p class="judulHal">Halaman ${i + 1} dari ${bagianHal.length}: ${s.dataset.judul}</p>`);
  });
  $$("input, textarea, select", form).forEach(el => { if (el.name !== "bagian") el.disabled = true; });
  $("#kotakRek").hidden = false;
  const keamanan = $$('input[name="bagian"]', form).find(r => r.value === SECURITY);
  keamanan.checked = true;
  keamanan.dispatchEvent(new Event("change", { bubbles: true }));
}
mulai();

// Isian teks bebas otomatis berhuruf kapital agar mudah dibaca (email dan nomor tidak diubah).
const KOLOM_KAPITAL = ["nama", "tempat_lahir", "alamat", "ibu", "bank", "pemilik"];
document.addEventListener("input", e => {
  const el = e.target;
  if (!KOLOM_KAPITAL.includes(el.name) || !("value" in el)) return;
  const besar = el.value.toUpperCase();
  if (besar === el.value) return;
  const a = el.selectionStart, b = el.selectionEnd;
  el.value = besar;
  try { el.setSelectionRange(a, b); } catch {}
});
for (const el of document.querySelectorAll(KOLOM_KAPITAL.map(n => `[name="${n}"]`).join(","))) el.style.textTransform = "uppercase";
