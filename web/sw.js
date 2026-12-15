// Service worker sederhana: agar web bisa dipasang di layar utama.
// Jaringan didahulukan supaya pembaruan langsung terlihat; data Supabase tidak pernah disimpan.
const CACHE = "mf-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const salin = res.clone(); caches.open(CACHE).then(c => c.put(r, salin)); }
    return res;
  }).catch(() => caches.match(r)));
});
