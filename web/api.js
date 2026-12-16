// Sambungan ke Supabase. Kunci publishable memang boleh terbuka; data dijaga aturan akses di database.
const SUPABASE_URL = "https://mitppkxsceonlicrnfvg.supabase.co";
const SUPABASE_KEY = "sb_publishable_PEBXPG4jm1zMwfhiEOIaGg_vIbyDqOV";
// Sesi karyawan di form dipisah dari sesi admin.
const SESI = document.body.dataset.sesi || "mf-sesi";

const sesi = () => { try { return JSON.parse(sessionStorage.getItem(SESI)); } catch { return null; } };

async function kirim(jalur, isi, token) {
  const headers = { apikey: SUPABASE_KEY, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  let res;
  try {
    res = await fetch(SUPABASE_URL + jalur, { method: "POST", headers, body: JSON.stringify(isi || {}) });
  } catch {
    throw new Error("Tidak bisa terhubung ke server. Cek internet Anda.");
  }
  const teks = await res.text();
  const data = teks ? JSON.parse(teks) : null;
  if (!res.ok) {
    const galat = new Error(data?.message || data?.msg || data?.error_description || "Permintaan gagal.");
    galat.status = res.status;
    galat.kode = data?.error_code;
    throw galat;
  }
  return data;
}

function simpanSesi(d) {
  sessionStorage.setItem(SESI, JSON.stringify({
    token: d.access_token, refresh: d.refresh_token, habis: Date.now() + (d.expires_in - 60) * 1000,
  }));
}

async function masuk(email, password) {
  simpanSesi(await kirim("/auth/v1/token?grant_type=password", { email, password }));
}

async function keluar() {
  const s = sesi();
  sessionStorage.removeItem(SESI);
  if (s) await kirim("/auth/v1/logout?scope=local", {}, s.token).catch(() => {});
}

// Sesi diperbarui otomatis bila hampir habis; mengembalikan token terbaru (atau undefined bila belum masuk).
async function tokenSegar() {
  let s = sesi();
  if (s && Date.now() > s.habis) {
    try {
      simpanSesi(await kirim("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh }));
    } catch {
      sessionStorage.removeItem(SESI);
    }
    s = sesi();
  }
  return s?.token;
}

// Memanggil fungsi database.
async function rpc(nama, isi) {
  return kirim("/rest/v1/rpc/" + nama, isi, await tokenSegar());
}
