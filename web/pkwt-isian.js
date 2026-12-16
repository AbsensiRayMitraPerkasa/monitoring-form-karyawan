// Isian PKWT yang sederhana: pilihan admin disusun menjadi butir pasal upah, waktu kerja, dan evaluasi.
// Teks pasal lainnya berasal dari templat bagian kerja di database.

// Sub bagian yang punya templat sendiri disimpan terpisah: "BAGIAN|JABATAN".
const kunciPkwt = i => (/^KEAMANAN/.test(i.bagian) && i.jabatan) || (/^KEBERSIHAN/.test(i.bagian) && i.jabatan === "KOORDINATOR")
  ? `${i.bagian}|${i.jabatan}` : i.bagian;
const namaKunci = k => k.replace("|", " — ");
const KUNCI_PKWT = ["KEAMANAN (SECURITY)|ANGGOTA", "KEAMANAN (SECURITY)|CHIEF", "KEAMANAN (SECURITY)|KOMANDAN REGU",
  "KEAMANAN (SECURITY)|WAKIL KOMANDAN REGU", "KEBERSIHAN (CLEANING SERVICE)|KOORDINATOR"];

const PILIHAN_YA = [
  ["bpjs_kes", "BPJS Kesehatan"], ["bpjs_tk", "BPJS Ketenagakerjaan"], ["seragam_kerja", "Seragam kerja"],
  ["peralatan", "Peralatan kerja"], ["thr_ya", "THR"], ["kompensasi", "Kompensasi PKWT"],
  ["lembur", "Uang lembur"], ["cuti", "Cuti tahunan"],
];
const KOLOM_SEDERHANA = ["klien", "alamat_klien", "tempat_ttd", "kode", "gaji", "tunjangan_jabatan", "mulai", "selesai",
  "hari_kerja", "jam_shift", "evaluasi_bulan", ...PILIHAN_YA.map(p => p[0])];

const rupiah = v => {
  const s = String(v ?? "").trim();
  return /^(rp\.?\s*)?[\d.,\s-]+$/i.test(s) ? "Rp " + Number(s.replace(/,\d*-?$/, "").replace(/\D/g, "")).toLocaleString("id-ID") : s;
};

// Nilai awal bila belum pernah diisi.
function awalPkwt(isi, kunci) {
  const produksi = kunci === "PRODUKSI";
  const jam = !/^KEAMANAN|^PENGAWAS/.test(kunci) ? ""
    : /\|CHIEF$/.test(kunci) ? "08.00 - 16.00" : "Shift Pagi: 07.00 - 15.00\nShift Siang: 15.00 - 23.00\nShift Malam: 23.00 - 07.00";
  const awal = { hari_kerja: produksi ? "" : "6", jam_shift: jam, evaluasi_bulan: "3", ...Object.fromEntries(PILIHAN_YA.map(p => [p[0], "ya"])) };
  return Object.fromEntries(KOLOM_SEDERHANA.map(k => [k, isi[k] ?? awal[k] ?? ""]));
}

const HARI_KERJA = Object.fromEntries(["satu", "dua", "tiga", "empat", "lima", "enam", "tujuh"].map((kata, i, semua) =>
  [i + 1, `${i + 1} (${kata}) hari dalam seminggu${i < 6 ? ` dengan libur ${6 - i} (${semua[5 - i]}) hari` : ""}`]));

// Menyusun aturan tersimpan menjadi teks siap cetak untuk buatPkwtDocx.
function susunPkwt(a) {
  const t = { ...a }, ya = k => a[k] === "ya";
  const gaji = rupiah(a.gaji);
  t.gaji = gaji.startsWith("Rp") ? gaji + " per bulan" : gaji;
  // Tunjangan khusus lokasi dipertahankan, kecuali baris cuti (sudah diatur lewat pilihan).
  const lain = String(a.tunjangan ?? "").split("\n").filter(b => b.trim() && !/cuti tahunan/i.test(b));
  t.tunjangan = [
    a.tunjangan_jabatan?.trim() && `- Tunjangan jabatan sebesar **${rupiah(a.tunjangan_jabatan)}** per bulan.`,
    ...lain,
    ya("thr_ya") && "- THR diberikan sejumlah 1 (satu) kali gaji pokok setelah PIHAK KEDUA bekerja di atas 1 (satu) tahun atau secara proporsional apabila PIHAK KEDUA bekerja di bawah 1 tahun.",
    ya("kompensasi") && "- Mendapatkan kompensasi sebesar 1 (satu) kali gaji atau proporsional sesuai bulan bekerja setelah masa PKWT berakhir.",
    "- Tanggal pembayaran gaji setiap awal bulan (per tanggal 1).",
    "- Metode pembayaran melalui transfer bank.",
    ya("bpjs_kes") && "- Tunjangan kesehatan berupa BPJS Kesehatan.",
    ya("bpjs_tk") && "- Diikutsertakan dalam BPJS Ketenagakerjaan.",
    ya("seragam_kerja") && "- Mendapatkan seragam / pakaian dinas kerja.",
    ya("peralatan") && "- Mendapatkan peralatan kerja sesuai kebutuhan pekerjaan.",
    ya("lembur") && "- Tunjangan lembur (apabila ada) dengan perhitungan sesuai ketentuan undang-undang / peraturan pemerintah yang berlaku.",
    ya("cuti") && "- PIHAK KEDUA yang telah bekerja 12 (dua belas) bulan berturut-turut berhak atas cuti tahunan maksimal 12 (dua belas) hari dengan tetap mendapatkan upah, dilaksanakan setelah mendapat persetujuan PIHAK PERTAMA.",
  ].filter(Boolean).join("\n");
  t.thr = "";

  const jam = String(a.jam_shift ?? "").split("\n").map(b => b.trim()).filter(Boolean);
  const atas = [
    HARI_KERJA[a.hari_kerja] && `- Hari kerja efektif ${HARI_KERJA[a.hari_kerja]} sesuai jadwal yang telah ditentukan.`,
    ...(jam.length ? ["- Pembagian jam kerja:", ...jam.map(b => "  - " + b)] : []),
  ].filter(Boolean);
  t.jam_kerja = [...atas, a.jam_kerja ?? ""].filter(Boolean).join("\n");

  if (a.evaluasi_bulan) {
    const setiap = `setiap ${a.evaluasi_bulan} bulan sekali`, lama = /setiap\s+\d+(\s*\([a-z ]+\))?\s*bulan(\s+sekali)?/i;
    t.evaluasi = lama.test(a.evaluasi ?? "") ? a.evaluasi.replace(lama, setiap)
      : [a.evaluasi, `- Perjanjian kerja ini akan dievaluasi ${setiap} berdasarkan penilaian kinerja dan evaluasi dari {KLIEN}.`].filter(Boolean).join("\n");
  }
  // Templat harian lepas menyebut "tanpa kompensasi"; dibuang bila kompensasi dipilih.
  if (ya("kompensasi")) for (const k of ["ruang_lingkup", "tata_tertib", "phk"]) {
    if (t[k]) t[k] = t[k].replace(/(pesangon), kompensasi,/g, "$1,").replace(/atau kompensasi /g, "");
  }
  return t;
}
