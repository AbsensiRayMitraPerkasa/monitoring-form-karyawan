// Data isian dikirim ke Supabase; foto dan dokumen diunggah ke penyimpanan privat setelah data tersimpan.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const kode = new URLSearchParams(location.search).get("k");
let lokasi = null;
const form = $("#isian");
let divisi = null; // hanya lokasi yang punya daftar divisi
const bagianHal = $$("section", form);
let hal = 0;
const foto = {}; // nama isian -> Blob hasil pengecilan

$$("fieldset.pilih").forEach(f => {
  for (const v of f.dataset.pilihan.split(",")) {
    f.insertAdjacentHTML("beforeend",
      `<label><input type="radio" name="${f.dataset.nama}" value="${v}" required><span>${v}</span></label>`);
  }
});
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

// Mengembalikan pesan untuk isian pertama yang salah, atau "" bila semua benar.
function periksa(section) {
  let pesan = "";
  for (const el of $$("input, select, textarea", section)) {
    if (el.type !== "file" && el.type !== "radio" && el.type !== "checkbox") {
      el.value = el.hasAttribute("data-angka") ? el.value.replace(/[\s.+-]/g, "") : el.value.trim();
    }
    const nama = el.closest("fieldset")?.querySelector("legend").textContent
      || el.closest("label").firstChild.textContent.trim();
    let salah = "";
    if (!el.validity.valid || (el.required && el.value === "")) salah = `${nama}: belum diisi.`;
    if (el.value && el.dataset.pola && !new RegExp(el.dataset.pola).test(el.value)) salah = el.dataset.pesan;
    if (salah && el.type === "checkbox") salah = "Centang pernyataan di atas sebelum mengirim.";
    el.setAttribute("aria-invalid", salah ? "true" : "false");
    pesan ||= salah;
  }
  return pesan;
}

function ringkas() {
  const nilai = n => form.elements[n].value;
  const baris = [["Lokasi", lokasi.nama], ["Bagian kerja", nilai("bagian")], ...(nilai("divisi") ? [["Divisi produksi", nilai("divisi")]] : []), ...(nilai("kontrak") ? [["Masa kontrak", nilai("kontrak")]] : []),["Nama lengkap", nilai("nama")], ["Tempat, tanggal lahir", nilai("tempat_lahir") + ", " + nilai("tgl_lahir").split("-").reverse().join("-")],
    ["Jenis kelamin", nilai("kelamin")], ["Status pernikahan", nilai("nikah")], ["Agama", nilai("agama")],
    ["Alamat", nilai("alamat")], ["Nomor HP", nilai("hp")], ["Email", nilai("email")], ["NIK", nilai("nik")],
    ["Nomor KK", nilai("kk")], ["Nama ibu kandung", nilai("ibu")], ...(nilai("punyarek") === "Punya rekening"
      ? [["Bank", nilai("bank")], ["Nomor rekening", nilai("rekening")], ["Pemilik rekening", nilai("pemilik")]]
      : [["Rekening bank", "Belum punya"]]),
    ["Ukuran baju", nilai("baju")], ["Ukuran celana", nilai("celana")], ["Ukuran sepatu", nilai("sepatu")]];
  const tabel = $("#ringkasan");
  tabel.textContent = "";
  for (const [a, b] of baris) {
    const tr = tabel.insertRow();
    tr.insertCell().textContent = a;
    tr.insertCell().textContent = b;
  }
  $("#pratinjau").textContent = "";
  for (const [kunci, judul] of [["cv", "CV"], ["lamaran", "Surat lamaran"], ["ijazah", "Ijazah terakhir"], ["ktp", "KTP"], ["fotokk", "Kartu Keluarga"], ["pasfoto", "Pas foto"]]) {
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
  if (memeriksa) return;
  if (sedangProses) { $("#galat").textContent = "Foto masih diproses, tunggu sebentar."; return; }
  const pesan = periksa(bagianHal[hal]);
  if (pesan) { $("#galat").textContent = pesan; return; }
  if (hal < bagianHal.length - 1) {
    if (bagianHal[hal].contains(form.elements.nik)) {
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
    folder = await rpc("mf_kirim_isian", { p_kode: kode, p_data: data });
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
  $("#akunAktif").hidden = true;
  form.reset();
  $("#selesai").hidden = false;
});
$("#kembali").addEventListener("click", () => { hal--; tampil(); });

async function unggahSemua(folder) {
  const gagal = [];
  for (const [jenis, blob] of Object.entries(foto)) {
    let ok = false;
    for (let coba = 0; coba < 3 && !ok; coba++) {
      try { await unggahBerkas(folder, jenis, blob); ok = true; } catch (e) { if (e.status === 400 || e.status === 403) break; }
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
  if (e.target.name !== "bagian") return;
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

// Login Google: Supabase mengembalikan token di bagian #... alamat halaman.
function ambilSesiDariAlamat() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has("access_token")) {
    simpanSesi({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_in: Number(h.get("expires_in")) });
  } else if (h.has("error")) {
    $("#galatAkun").textContent = "Gagal masuk: " + (h.get("error_description") || h.get("error"));
  } else return;
  history.replaceState(null, "", location.pathname + location.search);
}

function masukGoogle() {
  const p = new URLSearchParams({ provider: "google", redirect_to: location.origin + location.pathname + location.search, prompt: "select_account" });
  location.href = SUPABASE_URL + "/auth/v1/authorize?" + p;
}

const emailSesi = () => {
  const isi = sesi().token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(isi)).email;
};

$("#tombolGoogle").addEventListener("click", masukGoogle);
$$("[data-ganti]").forEach(t => t.addEventListener("click", async () => { await keluar(); masukGoogle(); }));

// Mengembalikan true bila sudah masuk. Isian ganda dicek dari NIK, bukan dari akun.
async function periksaAkun() {
  ambilSesiDariAlamat();
  if (sesi()) {
    try {
      await tokenSegar();
      if (!sesi()) throw Object.assign(new Error("Sesi habis."), { status: 401 });
      const email = emailSesi();
      $("#akunAktif b").textContent = email;
      $("#akunAktif").hidden = false;
      form.elements.email.value = email;
      return true;
    } catch (e) {
      if (e.status === 401 || e.status === 403) await keluar();
      else $("#galatAkun").textContent = e.message;
    }
  }
  $("#masukAkun").hidden = false;
  return false;
}

async function mulai() {
  try {
    lokasi = kode ? await kirim("/rest/v1/rpc/mf_form", { p_kode: kode }) : null;
  } catch (e) {
    $("#takAda").textContent = e.message;
  }
  if (!lokasi) { $("#takAda").hidden = false; return; }
  divisi = lokasi.divisi;
  if (divisi) {
    const pilih = form.elements.divisi;
    pilih.add(new Option("Pilih divisi…", ""));
    divisi.forEach(d => pilih.add(new Option(d, d)));
  }
  $("#namaLokasi").textContent = lokasi.nama;
  if (!await periksaAkun()) return;
  $("#langkah").innerHTML = "<i></i>".repeat(bagianHal.length);
  form.hidden = false;
  tampil();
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
