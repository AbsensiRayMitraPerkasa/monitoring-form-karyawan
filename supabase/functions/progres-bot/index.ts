// Dipanggil bot pengingat: menyusun rekap per PIC, sama dengan tombol Ingatkan di halaman Rekap PIC.
// Tanpa JWT; pemanggil diperiksa lewat header x-kunci di fungsi database mf_bot_data. Tidak memuat data pribadi karyawan.
// @ts-nocheck
import { createClient } from "npm:@supabase/supabase-js@2";

const kunciServer = () => {
  const baru = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (baru && JSON.parse(baru).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
};
const DASAR = "https://absensiraymitraperkasa.github.io/monitoring-form-karyawan/form.html?k=";

const KE_KATEGORI = {
  "KEAMANAN (SECURITY)": ["KEAMANAN"], "KEBERSIHAN (CLEANING SERVICE)": ["KEBERSIHAN"], "PENGEMUDI (DRIVER)": ["PENGEMUDI"],
  "PRAMUBAKTI /ADMINISTRASI / PTSP / FO": ["ADMINISTRASI", "PRAMUBAKTI"], "PRODUKSI": ["PRODUKSI"],
  "PENGAWAS (LEADER)": ["KEAMANAN", "KEBERSIHAN", "PRAMUBAKTI", "ADMINISTRASI", "PENGEMUDI"],
  "TEKNISI": ["LAINNYA", "GABUNGAN"], "SALES": ["SALES DAN MD", "LAINNYA", "GABUNGAN"], "TENAGA LAPANGAN": ["LAINNYA", "GABUNGAN", "SALES DAN MD"],
};
function rinci(l, ringkasIsian) {
  const baris = new Map();
  for (const b of l.bagian) {
    if (!baris.has(b.kategori)) baris.set(b.kategori, { kat: b.kategori, bagian: [], pic: new Set(), target: 0, isi: 0 });
    const r = baris.get(b.kategori); r.bagian.push(b.bagian); r.pic.add(b.pic || "-"); r.target += b.jumlah;
  }
  let lain = 0;
  for (const { bagian, n } of ringkasIsian.get(l.id) || []) {
    const cocok = (KE_KATEGORI[bagian] || []).find(k => baris.has(k));
    const tujuan = cocok || (baris.has("GABUNGAN") ? "GABUNGAN" : baris.has("LAINNYA") ? "LAINNYA" : baris.size === 1 ? [...baris.keys()][0] : null);
    if (tujuan) baris.get(tujuan).isi += n; else lain += n;
  }
  return [...baris.values()].map(r => ({ ...r, pic: [...r.pic], kurang: Math.max(0, r.target - r.isi) }));
}

function susun({ lokasi, ringkas, hp }) {
  const ringkasIsian = new Map();
  for (const r of ringkas) ringkasIsian.set(r.lokasi_id, [...(ringkasIsian.get(r.lokasi_id) || []), r]);
  const semua = lokasi.map(l => {
    const target = l.bagian.reduce((n, b) => n + b.jumlah, 0), isi = Math.min(l.terisi, target);
    return { ...l, target, isi, kurang: target - isi };
  }).filter(l => l.target > 0);
  const pics = [...new Set(semua.flatMap(l => l.bagian.map(b => b.pic)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"));
  return pics.map(pic => {
    const pegang = semua.filter(l => l.bagian.some(b => b.pic === pic));
    const kurang = pegang.filter(l => l.kurang > 0).sort((a, b) => b.kurang - a.kurang || a.nama.localeCompare(b.nama, "id"));
    const teks = kurang.map((l, i) => {
      const rincian = rinci(l, ringkasIsian).filter(x => x.pic.includes(pic) && x.kurang > 0)
        .map(x => `${x.bagian.join("/")} kurang ${x.kurang}`).join(", ");
      return `${i + 1}. ${l.nama}\n   ${l.isi === 0 ? "BELUM ADA yang mengisi" : `Terisi ${l.isi} dari ${l.target}`}${rincian ? " (" + rincian + ")" : ""}\n   Link form: ${DASAR}${l.kode}`;
    }).join("\n\n");
    return { pic, nomor: hp[pic] || null, lokasi_dipegang: pegang.length, lokasi_kurang: kurang.length,
      pesan: kurang.length ? `Halo ${pic}, pengingat pengisian data karyawan.\n\nLokasi yang masih kurang (${kurang.length}):\n\n${teks}\n\nMohon dibantu mengingatkan karyawan agar segera mengisi form. Terima kasih.` : null };
  });
}

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL"), kunciServer(), { auth: { persistSession: false } });
  const { data, error } = await db.rpc("mf_bot_data", { p_kunci: req.headers.get("x-kunci") ?? "" });
  if (error) return Response.json({ galat: error.message }, { status: error.code === "42501" ? 401 : 500 });
  return Response.json({ waktu: new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }), pic: susun(data) });
});
