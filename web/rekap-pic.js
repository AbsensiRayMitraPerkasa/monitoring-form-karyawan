// Rekap PIC lapangan: progres pengisian tiap PIC menurut lokasi yang dipegangnya.
const $ = s => document.querySelector(s);
const aman = t => String(t).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const angka = n => n.toLocaleString("id-ID");
const TANPA = "Belum ada PIC";

// Status satu lokasi: lengkap = semua anggota sudah mengisi, progres = sebagian, kosong = belum ada yang mengisi.
const TAHAP = [
  ["lengkap", "Sudah lengkap", "#3ddc97"],
  ["progres", "Masih progres", "#ffc857"],
  ["kosong", "Belum mengisi", "#ff6b7a"],
];
const warna = Object.fromEntries(TAHAP.map(([k, , c]) => [k, c]));
const nama = Object.fromEntries(TAHAP.map(([k, n]) => [k, n]));
const tahap = (isi, target) => isi >= target ? "lengkap" : isi === 0 ? "kosong" : "progres";

let data = [];
const buka = new Set(); // PIC yang daftar lokasinya sedang dibuka

function kelompok() {
  const peta = new Map();
  for (const l of data.filter(x => x.aktif)) {
    const target = l.bagian.reduce((n, b) => n + b.jumlah, 0);
    if (target <= 0) continue;
    const isi = Math.min(l.terisi, target);
    const per = new Map();
    for (const b of l.bagian) per.set(b.pic || TANPA, [...(per.get(b.pic || TANPA) || []), b.bagian]);
    for (const [pic, bagian] of per) {
      if (!peta.has(pic)) peta.set(pic, { pic, lokasi: [], lengkap: 0, progres: 0, kosong: 0 });
      const g = peta.get(pic), t = tahap(isi, target);
      g[t]++;
      g.lokasi.push({ nama: l.nama, bagian, isi, target, t, persen: Math.round(100 * isi / target) });
    }
  }
  return [...peta.values()].sort((a, b) => (a.pic === TANPA) - (b.pic === TANPA) ||
    (b.lokasi.length - b.lengkap) - (a.lokasi.length - a.lengkap) || a.pic.localeCompare(b.pic, "id"));
}

function gambar() {
  const q = $("#cari").value.trim().toLowerCase();
  const st = $("#status").value;
  const semua = kelompok();
  const lok = semua.filter(g => g.pic !== TANPA);
  const total = new Set(data.filter(l => l.aktif && l.bagian.some(b => b.jumlah > 0)).map(l => l.id)).size;
  // ringkasan per lokasi (tanpa dihitung ganda untuk lokasi yang dipegang beberapa PIC)
  const per = { lengkap: 0, progres: 0, kosong: 0 };
  let sudah = 0, target = 0;
  for (const l of data.filter(x => x.aktif)) {
    const t = l.bagian.reduce((n, b) => n + b.jumlah, 0);
    if (t <= 0) continue;
    const i = Math.min(l.terisi, t);
    per[tahap(i, t)]++; sudah += i; target += t;
  }
  const tanpa = semua.find(g => g.pic === TANPA);
  $("#ringkas").innerHTML = [
    [lok.length, "PIC memegang lokasi"], [total, "Lokasi dipantau"],
    [per.lengkap, "Lokasi sudah lengkap"], [per.progres, "Lokasi masih progres"],
    [per.kosong, "Lokasi belum mengisi"], [tanpa ? tanpa.lokasi.length : 0, "Lokasi belum ada PIC"],
    [target ? Math.round(100 * sudah / target) + "%" : "0%", `Anggota sudah mengisi (${angka(sudah)} dari ${angka(target)})`],
  ].map(([n, t]) => `<div class="angka"><b>${typeof n === "number" ? angka(n) : n}</b><span>${t}</span></div>`).join("");
  $("#legenda").innerHTML = TAHAP.map(([, n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("");

  const baris = semua.map(g => {
    const cocokPic = !q || g.pic.toLowerCase().includes(q);
    const l = g.lokasi.filter(x => (cocokPic || x.nama.toLowerCase().includes(q)) &&
      (!st || (st === "belum" ? x.t !== "lengkap" : x.t === st)));
    return { ...g, tampil: l };
  }).filter(g => g.tampil.length);

  $("#rekap").innerHTML = baris.map(g => {
    const n = g.lokasi.length, belum = n - g.lengkap;
    const buka_ = buka.has(g.pic) || Boolean(q || st);
    return `<details class="pic" data-pic="${aman(g.pic)}" ${buka_ ? "open" : ""}>
      <summary>
        <div class="pn"><b>${aman(g.pic)}</b><small>${n} lokasi</small></div>
        <div class="pm">
          <div class="pb" role="img" aria-label="${g.lengkap} dari ${n} lokasi sudah lengkap">${TAHAP.map(([k, , c]) =>
            g[k] ? `<i style="width:${(100 * g[k] / n).toFixed(2)}%;background:${c}"></i>` : "").join("")}</div>
          <div class="pk"><b>${g.lengkap}</b> dari ${n} lokasi sudah lengkap (${Math.round(100 * g.lengkap / n)}%) ·
            ${belum ? `<span class="kr">${belum} lokasi belum lengkap</span>` : '<span class="lg">semua sudah lengkap</span>'}</div>
          <div class="pl">${TAHAP.map(([k, nm, c]) => `<span><i style="background:${c}"></i>${g[k]} ${nm.toLowerCase()}</span>`).join("")}</div>
        </div>
      </summary>
      <ul class="lok">${[...g.tampil].sort((a, b) => ["kosong", "progres", "lengkap"].indexOf(a.t) - ["kosong", "progres", "lengkap"].indexOf(b.t) ||
        a.persen - b.persen || a.nama.localeCompare(b.nama, "id")).map(x => `
        <li>
          <div class="ln"><b>${aman(x.nama)}</b><small>${x.bagian.map(aman).join(", ")}</small></div>
          <div class="lb"><div class="bar"><i style="width:${x.persen}%;background:${warna[x.t]}"></i></div>
            <span>${angka(x.isi)}/${angka(x.target)} · ${x.persen}%</span></div>
          <span class="chip" style="--c:${warna[x.t]}">${nama[x.t]}</span>
        </li>`).join("")}</ul>
    </details>`;
  }).join("") || "<p class='hasil'>Tidak ada data yang cocok.</p>";
}

function pesan(t) { $("#pesan").textContent = t; $("#pesan").hidden = !t; }

async function muat() {
  try {
    data = await rpc("mf_daftar_lokasi");
    pesan("");
    gambar();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return location.replace("index.html");
    pesan(e.message);
  }
}

$("#cari").addEventListener("input", gambar);
$("#status").addEventListener("change", gambar);
$("#rekap").addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || d.dataset.pic === undefined) return;
  d.open ? buka.add(d.dataset.pic) : buka.delete(d.dataset.pic);
}, true);
$("#keluar").addEventListener("click", async () => { await keluar(); location.replace("index.html"); });

if (sesi()) muat(); else location.replace("index.html");
