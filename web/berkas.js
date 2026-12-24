// Berkas karyawan di Supabase Storage (bucket privat "dokumen-karyawan").
// Jalur: <folder>/<jenis>.<jpg|png|pdf>; folder = kolom isian.folder.
const BUCKET = "dokumen-karyawan";
const JENIS_BERKAS = [
  ["ktp", "Foto KTP"], ["fotokk", "Foto Kartu Keluarga"], ["pasfoto", "Pas foto"],
  ["cv", "CV"], ["lamaran", "Surat lamaran"], ["ijazah", "Ijazah terakhir"],
  ["gadapratama", "Sertifikat Gada Pratama", "satpam"], ["gadamadya", "Sertifikat Gada Madya", "satpam"],
  ["gadautama", "Sertifikat Gada Utama", "satpam"], ["skck", "SKCK", "satpam"],
  ["sehat", "Surat keterangan sehat", "satpam"], ["kta", "Kartu Tanda Anggota (KTA)", "satpam"],
  ["lainsatu", "Sertifikat lain 1", "satpam"], ["laindua", "Sertifikat lain 2", "satpam"], ["laintiga", "Sertifikat lain 3", "satpam"],
];
const NAMA_BERKAS = Object.fromEntries(JENIS_BERKAS);
// Pilihan checklist di kotak Link Form: kelengkapan yang bisa diminta per lokasi, khusus bagian keamanan.
const PILIHAN_SATPAM = [
  ["gadapratama", "Sertifikat Gada Pratama"], ["gadamadya", "Sertifikat Gada Madya"], ["gadautama", "Sertifikat Gada Utama"],
  ["lamaran", "Surat lamaran"], ["skck", "SKCK"], ["sehat", "Surat keterangan sehat"],
  ["kta", "Kartu Tanda Anggota (KTA)"], ["lain", "Sertifikat lain yang dimiliki"],
];
const SEMUA_SATPAM = PILIHAN_SATPAM.map(p => p[0]);
// Jenis berkas yang diminta dari karyawan ini (kosong bila bukan keamanan). "lain" berarti tiga tempat unggah.
const jenisDiminta = (bagian, diminta = []) => bagian !== "KEAMANAN (SECURITY)" ? []
  : JENIS_BERKAS.map(j => j[0]).filter(j => diminta.includes(j.startsWith("lain") ? "lain" : j));
// Daftar berkas biasa, ditambah berkas satpam yang diminta atau sudah terunggah.
const berkasUntuk = (bagian, diminta, ada = []) => {
  const minta = jenisDiminta(bagian, diminta);
  return JENIS_BERKAS.filter(([jenis, , khusus]) => !khusus || minta.includes(jenis) || ada.includes(jenis));
};
const LEBAR_MAKS = 1600, BATAS_BAITA = 5 * 1024 * 1024;

// Foto diperkecil dan dijadikan JPEG; PDF dibiarkan. Melempar "besar" bila PDF melebihi batas.
async function siapkanBerkas(file) {
  if (file.type === "application/pdf") {
    if (file.size > BATAS_BAITA) throw new Error("besar");
    return file;
  }
  const gambar = await createImageBitmap(file);
  const skala = Math.min(1, LEBAR_MAKS / Math.max(gambar.width, gambar.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  const k = kanvas.getContext("2d");
  k.fillStyle = "#fff";
  k.fillRect(0, 0, kanvas.width, kanvas.height);
  k.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  const hasil = await new Promise(ok => kanvas.toBlob(ok, "image/jpeg", 0.8));
  if (hasil.size > BATAS_BAITA) throw new Error("besar");
  return hasil;
}
const ekstensi = blob => blob.type === "application/pdf" ? "pdf" : blob.type === "image/png" ? "png" : "jpg";

async function panggilBerkas(metode, jalur, isi, tipe, tambahan = {}) {
  const token = await tokenSegar();
  const headers = { apikey: SUPABASE_KEY, ...tambahan };
  if (token) headers.Authorization = "Bearer " + token;
  if (tipe) headers["Content-Type"] = tipe;
  let res;
  try { res = await fetch(SUPABASE_URL + "/storage/v1" + jalur, { method: metode, headers, body: isi }); }
  catch { throw new Error("Tidak bisa terhubung ke server. Cek internet Anda."); }
  const teks = await res.text();
  const data = teks ? JSON.parse(teks) : null;
  if (!res.ok) { const e = new Error(data?.message || data?.error || "Berkas gagal diproses."); e.status = res.status; throw e; }
  return data;
}

const unggahBerkas = (folder, jenis, blob, timpa = false) =>
  panggilBerkas("POST", `/object/${BUCKET}/${folder}/${jenis}.${ekstensi(blob)}`, blob, blob.type,
    timpa ? { "x-upsert": "true" } : {});
// Berkas pengganti dari karyawan bernama <jenis>-<waktu>; yang berlaku adalah yang terbaru.
const jenisDari = nama => nama.replace(/(-\d{13})?\.[^.]+$/, "");
const waktuDari = nama => Number(nama.match(/-(\d{13})\./)?.[1] || 0);
async function namaBerkas(folder) {
  const r = await panggilBerkas("POST", `/object/list/${BUCKET}`, JSON.stringify({ prefix: folder, limit: 100 }), "application/json");
  return (r || []).map(x => x.name).filter(Boolean).sort((a, b) => waktuDari(a) - waktuDari(b));
}
// Daftar berkas satu folder: { jenis: namaFile terbaru }
const daftarBerkas = async folder => Object.fromEntries((await namaBerkas(folder)).map(n => [jenisDari(n), n]));
async function tautanBerkas(folder, nama) {
  const r = await panggilBerkas("POST", `/object/sign/${BUCKET}/${folder}/${nama}`, JSON.stringify({ expiresIn: 600 }), "application/json");
  return SUPABASE_URL + "/storage/v1" + r.signedURL;
}
// Menghapus semua versi dari jenis berkas itu.
async function hapusBerkas(folder, nama) {
  const prefixes = (await namaBerkas(folder)).filter(n => jenisDari(n) === jenisDari(nama)).map(n => `${folder}/${n}`);
  return panggilBerkas("DELETE", `/object/${BUCKET}`, JSON.stringify({ prefixes }), "application/json");
}
