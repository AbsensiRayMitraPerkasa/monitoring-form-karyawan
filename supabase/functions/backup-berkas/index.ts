// Dipanggil Apps Script (drive-backup/backup.gs): memberi daftar berkas baru beserta tautan unduh sementara.
// Tanpa JWT; pemanggil diperiksa lewat header x-kunci di fungsi database mf_backup_daftar.
import { createClient } from "npm:@supabase/supabase-js@2";

const kunciServer = () => {
  const baru = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (baru && JSON.parse(baru).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
};
const balas = (isi: unknown, status = 200) => Response.json(isi, { status });

Deno.serve(async (req) => {
  if (req.method !== "POST") return balas({ galat: "Gunakan POST." }, 405);
  const { sejak = "1970-01-01T00:00:00Z", jalur = "" } = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, kunciServer(), { auth: { persistSession: false } });
  const { data, error } = await db.rpc("mf_backup_daftar",
    { p_kunci: req.headers.get("x-kunci") ?? "", p_sejak: sejak, p_jalur: jalur });
  if (error) return balas({ galat: error.message }, error.code === "42501" ? 401 : 500);
  if (!data.length) return balas({ berkas: [] });
  const tautan = await db.storage.from("dokumen-karyawan").createSignedUrls(data.map((b: { jalur: string }) => b.jalur), 600);
  if (tautan.error) return balas({ galat: tautan.error.message }, 500);
  return balas({ berkas: data.map((b: object, i: number) => ({ ...b, url: tautan.data[i].signedUrl })) });
});
