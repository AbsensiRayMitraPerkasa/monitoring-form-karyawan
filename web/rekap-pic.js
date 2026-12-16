// Rekap PIC lapangan: progres pengisian tiap PIC menurut lokasi yang dipegangnya.
const $ = s => document.querySelector(s);
const aman = t => String(t).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const angka = n => n.toLocaleString("id-ID");
const TANPA = "Belum ada PIC";

// Tahap satu lokasi: lengkap = semua anggota sudah mengisi, progres = sebagian, kosong = belum ada yang mengisi.
const TAHAP = [
  ["lengkap", "Sudah lengkap", "#3ddc97", "semua anggotanya sudah mengisi"],
  ["progres", "Masih progres", "#ffc857", "sebagian anggota sudah mengisi"],
  ["kosong", "Belum mengisi", "#ff6b7a", "belum ada satu pun yang mengisi"],
];
const WARNA = Object.fromEntries(TAHAP.map(t => [t[0], t[2]]));
const NAMA = Object.fromEntries(TAHAP.map(t => [t[0], t[1]]));
const URUT = { kosong: 0, progres: 1, lengkap: 2 };
const tahap = (isi, target) => isi >= target ? "lengkap" : isi === 0 ? "kosong" : "progres";

let lokasi = [];   // lokasi aktif yang punya anggota, sudah dihitung
let fPic = "";     // "" = semua PIC
let status = "semua";
let pilih = null;  // id lokasi terpilih

// Pilihan bagian di form karyawan -> kategori bagian di daftar lokasi.
const KE_KATEGORI = {
  "KEAMANAN (SECURITY)": ["KEAMANAN"], "KEBERSIHAN (CLEANING SERVICE)": ["KEBERSIHAN"], "PENGEMUDI (DRIVER)": ["PENGEMUDI"],
  "PRAMUBAKTI /ADMINISTRASI / PTSP / FO": ["ADMINISTRASI", "PRAMUBAKTI"], "PRODUKSI": ["PRODUKSI"],
  "PENGAWAS (LEADER)": ["KEAMANAN", "KEBERSIHAN", "PRAMUBAKTI", "ADMINISTRASI", "PENGEMUDI"],
  "TEKNISI": ["LAINNYA", "GABUNGAN"], "SALES": ["SALES DAN MD", "LAINNYA", "GABUNGAN"], "TENAGA LAPANGAN": ["LAINNYA", "GABUNGAN", "SALES DAN MD"],
};
let ringkasIsian = new Map(); // id lokasi -> [{bagian, n}]
let hpPic = {};               // nama PIC -> nomor WhatsApp

// Rincian satu lokasi per kategori bagian: target, sudah mengisi, kurang, PIC. "lain" = isian yang tidak cocok dengan bagian mana pun.
function rinci(l) {
  const baris = new Map();
  for (const b of l.bagian) {
    if (!baris.has(b.kategori)) baris.set(b.kategori, { kat: b.kategori, bagian: [], pic: new Set(), target: 0, isi: 0 });
    const r = baris.get(b.kategori); r.bagian.push(b.bagian); r.pic.add(b.pic || TANPA); r.target += b.jumlah;
  }
  let lain = 0;
  for (const { bagian, n } of ringkasIsian.get(l.id) || []) {
    const cocok = (KE_KATEGORI[bagian] || []).find(k => baris.has(k));
    const tujuan = cocok || (baris.has("GABUNGAN") ? "GABUNGAN" : baris.has("LAINNYA") ? "LAINNYA" : baris.size === 1 ? [...baris.keys()][0] : null);
    if (tujuan) baris.get(tujuan).isi += n; else lain += n;
  }
  return { baris: [...baris.values()].map(r => ({ ...r, pic: [...r.pic], kurang: Math.max(0, r.target - r.isi) })), lain };
}

function siapkan(data) {
  lokasi = data.filter(l => l.aktif).map(l => {
    const target = l.bagian.reduce((n, b) => n + b.jumlah, 0);
    const isi = Math.min(l.terisi, target);
    const pic = [...new Set(l.bagian.map(b => b.pic || TANPA))].sort((a, b) => (a === TANPA) - (b === TANPA) || a.localeCompare(b, "id"));
    return { id: l.id, nama: l.nama, kode: l.kode, bagian: l.bagian, target, isi, kurang: target - isi, pic,
      t: target ? tahap(isi, target) : "kosong", persen: target ? Math.round(100 * isi / target) : 0 };
  }).filter(l => l.target > 0);
}
const pegang = (l, p) => !p || l.pic.includes(p);
const picDari = l => l.pic.join(", ");

function kelompokPic() {
  const peta = new Map();
  for (const l of lokasi) for (const p of l.pic) {
    if (!peta.has(p)) peta.set(p, { pic: p, n: 0, lengkap: 0, progres: 0, kosong: 0 });
    const g = peta.get(p); g.n++; g[l.t]++;
  }
  return [...peta.values()].sort((a, b) => (a.pic === TANPA) - (b.pic === TANPA) ||
    (b.n - b.lengkap) - (a.n - a.lengkap) || a.pic.localeCompare(b.pic, "id"));
}

function ringkas() {
  const T = lokasi.reduce((n, l) => n + l.target, 0), I = lokasi.reduce((n, l) => n + l.isi, 0), p = T ? 100 * I / T : 0;
  const C = 2 * Math.PI * 44, per = Object.fromEntries(TAHAP.map(t => [t[0], lokasi.filter(l => l.t === t[0]).length]));
  $("#cincin").innerHTML = `<svg viewBox="0 0 110 110" width="100%" height="100%" aria-hidden="true">
    <defs><linearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff0bd"/><stop offset="1" stop-color="#3d8bff"/></linearGradient></defs>
    <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="11"/>
    <circle cx="55" cy="55" r="44" fill="none" stroke="url(#gr)" stroke-width="11" stroke-linecap="round"
      stroke-dasharray="${(C * p / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 55 55)"/></svg>
    <div class="t"><b>${p.toFixed(1).replace(".", ",")}%</b><span>sudah mengisi</span></div>`;
  $("#besar").innerHTML = `${angka(I)} <span>dari ${angka(T)} anggota</span>`;
  const tanpa = lokasi.filter(l => l.pic.includes(TANPA)).length;
  $("#kpi").innerHTML = [
    [lokasi.length, "Total lokasi", "yang dipantau pengisiannya", "#c3c9ec"],
    ...TAHAP.map(([k, n, c, d]) => [per[k], n, d, c]),
    [tanpa, "Belum ada PIC", "punya bagian tanpa PIC", "#ff9ad0"],
  ].map(([a, b, d, c]) => `<div><b>${angka(a)}<u>lokasi</u></b><span><i style="background:${c}"></i>${b}</span><em>${d}</em></div>`).join("");
  $("#info").textContent = `${angka(lokasi.length)} lokasi aktif dipantau · ${kelompokPic().filter(g => g.pic !== TANPA).length} PIC lapangan`;
}

function grafikTop() {
  const pics = kelompokPic().map(g => g.pic);
  const kurang = p => lokasi.filter(l => pegang(l, p)).reduce((n, l) => n + l.kurang, 0);
  const h = [["", "Semua PIC", kurang("")], ...pics.map(p => [p, p, kurang(p)])]
    .map(([v, n, k]) => `<option value="${aman(v)}" ${fPic === v ? "selected" : ""}>${aman(n)} (${angka(k)} belum mengisi)</option>`).join("");
  $("#rchips").innerHTML = h;
  $("#rchips").value = fPic;
  const top = lokasi.filter(l => pegang(l, fPic) && l.kurang > 0).sort((a, b) => b.kurang - a.kurang || a.nama.localeCompare(b.nama, "id")).slice(0, 5);
  if (!top.length) { $("#top").innerHTML = '<div class="kosong">Semua anggota di sini sudah mengisi.</div>'; return; }
  const mx = top[0].kurang;
  $("#top").innerHTML = `<div class="topbar-head"><span>Lokasi</span><span>Belum mengisi (orang)</span></div>` + top.map((l, i) =>
    `<button class="toprow" data-k="${l.id}" title="Klik untuk membuka lokasi ini di daftar">
      <span class="tn"><b>${i + 1}. ${aman(l.nama)}</b><small>${l.isi} dari ${l.target} sudah mengisi · ${aman(picDari(l))}</small></span>
      <span class="tb"><i style="width:${Math.max(4, 100 * l.kurang / mx).toFixed(1)}%"></i><em>${l.kurang}</em></span></button>`).join("");
}

function grafikPic() {
  $("#legenda").innerHTML = TAHAP.map(([, n, c, d]) => `<span title="${aman(d)}"><i style="background:${c}"></i>${n}</span>`).join("");
  $("#picBar").innerHTML = kelompokPic().map(g => {
    const belum = g.n - g.lengkap;
    return `<div class="picrow ${fPic === g.pic ? "sel" : ""}" data-p="${aman(g.pic)}" role="button" tabindex="0">
      <div class="pn"><b>${aman(g.pic)}</b><small>${g.n} lokasi</small>${g.pic !== TANPA ? `<button type="button" class="btn kecil" data-ingat="${aman(g.pic)}" ${belum ? "" : "disabled"}>Ingatkan</button>` : ""}</div>
      <div class="pb" role="img" aria-label="${g.lengkap} dari ${g.n} lokasi sudah lengkap">${TAHAP.map(([k, , c]) =>
        g[k] ? `<i style="width:${(100 * g[k] / g.n).toFixed(2)}%;background:${c}"></i>` : "").join("")}</div>
      <div class="pk"><b>${g.lengkap}</b> dari ${g.n} lokasi sudah lengkap (${Math.round(100 * g.lengkap / g.n)}%) · ${belum ? `<span class="kr">${belum} lokasi belum lengkap</span>` : '<span class="lg">semua sudah lengkap</span>'}</div>
      <div class="pl">${TAHAP.map(([k, n, c]) => `<span><i style="background:${c}"></i>${g[k]} ${n.toLowerCase()}</span>`).join("")}</div></div>`;
  }).join("") || '<div class="kosong">Belum ada data.</div>';
}

function tersaring() {
  const q = $("#cari").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return lokasi.filter(l => pegang(l, fPic) && (status === "semua" || l.t === status) && q.every(w => l.nama.toLowerCase().includes(w)))
    .sort((a, b) => q.length ? a.nama.localeCompare(b.nama, "id") : URUT[a.t] - URUT[b.t] || a.persen - b.persen || a.nama.localeCompare(b.nama, "id"));
}

function daftar() {
  const pics = kelompokPic().map(g => g.pic);
  $("#fPic").innerHTML = `<option value="">Semua PIC (${lokasi.length})</option>` + pics.map(p =>
    `<option value="${aman(p)}" ${p === fPic ? "selected" : ""}>${aman(p)} (${lokasi.filter(l => pegang(l, p)).length})</option>`).join("");
  const dasar = lokasi.filter(l => pegang(l, fPic)), n = s => s === "semua" ? dasar.length : dasar.filter(l => l.t === s).length;
  $("#chips").innerHTML = [["semua", "Semua"], ["progres", "Progres"], ["kosong", "Belum mengisi"], ["lengkap", "Lengkap"]]
    .map(([s, t]) => `<button class="rchip ${status === s ? "on" : ""}" data-s="${s}">${t} ${n(s)}</button>`).join("");
  const f = tersaring();
  if (!f.some(l => l.id === pilih)) pilih = f.length ? f[0].id : null;
  $("#daftar").innerHTML = f.map(l => `<button class="item ${l.id === pilih ? "sel" : ""}" data-k="${l.id}">
      <div class="nm">${aman(l.nama)}</div><div class="picn">PIC ${aman(picDari(l))}</div>
      <div class="bar"><i style="width:${l.persen}%;background:${WARNA[l.t]}"></i></div>
      <div class="mt"><span>${l.isi}/${l.target} · ${l.persen}%</span><span>${l.kurang > 0 ? "kurang " + l.kurang : "✓ lengkap"}</span></div></button>`).join("")
    || '<div class="kosong">Lokasi tidak ditemukan.</div>';
  detail();
}

const cacheNama = new Map(); // id lokasi -> daftar isian (nama, bagian)
async function muatNama(l) {
  const kotak = $("#namaPengisi"); if (!kotak) return;
  try {
    if (!cacheNama.has(l.id)) cacheNama.set(l.id, ((await rpc("mf_daftar_isian", { p_lokasi_id: l.id })) || {}).isian || []);
  } catch (e) { kotak.textContent = e.message; return; }
  if (pilih !== l.id) return;
  const sudah = cacheNama.get(l.id).filter(i => !i.uji);
  const per = new Map();
  for (const i of sudah) per.set(i.bagian, [...(per.get(i.bagian) || []), [i.nama, [i.jabatan, i.penempatan].filter(Boolean).join(" ")].filter(Boolean).join(" — ")]);
  kotak.innerHTML = sudah.length
    ? [...per].map(([bg, nm]) => `<div class="pengisi"><b>${aman(bg)}</b> <small>${nm.length} orang</small><div>${nm.map(n => `<span class="nama-chip">${aman(n)}</span>`).join("")}</div></div>`).join("")
    : '<p class="sub">Belum ada yang mengisi.</p>';
}

function detail() {
  const l = lokasi.find(x => x.id === pilih);
  if (!l) { $("#detail").innerHTML = '<div class="kosong">Pilih lokasi di daftar untuk melihat rinciannya.</div>'; return; }
  const { baris, lain } = rinci(l);
  const ket = l.t === "lengkap" ? `<b>✓ Semua anggota sudah mengisi</b><div>${l.target} dari ${l.target} orang.</div>`
    : l.t === "kosong" ? `<b>⚠ Belum ada yang mengisi</b><div>${l.target} anggota belum mengisi sama sekali.</div>`
    : `<b>⚠ Kekurangan ${l.kurang} orang</b><div>${l.isi} dari ${l.target} anggota baru mengisi.</div>`;
  $("#detail").innerHTML = `<h3>${aman(l.nama)}</h3><small class="sub">PIC: ${aman(picDari(l))}</small>
    <div class="status-ket" style="--c:${WARNA[l.t]}">${ket}</div>
    <div class="bar" style="height:9px"><i style="width:${l.persen}%;background:${WARNA[l.t]}"></i></div>
    <table class="tabel" style="margin-top:14px"><thead><tr><th>Bagian kerja</th><th>PIC</th><th class="r">Target</th><th class="r">Sudah</th><th class="r">Kurang</th></tr></thead><tbody>${
      baris.map(r => `<tr><td>${aman(r.bagian.join(", "))}</td><td>${aman(r.pic.join(", "))}</td><td class="r">${angka(r.target)}</td><td class="r">${angka(r.isi)}</td>
        <td class="r" style="color:${r.kurang ? "#ffc857" : "#3ddc97"};font-weight:700">${r.kurang ? angka(r.kurang) : "✓"}</td></tr>`).join("")}</tbody></table>
    ${lain ? `<p class="sub">${lain} isian tidak cocok dengan bagian kerja mana pun di lokasi ini.</p>` : ""}
    <h4 class="judul-kecil">Yang sudah mengisi</h4><div id="namaPengisi" class="sub">Memuat nama…</div>`;
  muatNama(l);
}

function gambar() { ringkas(); grafikTop(); grafikPic(); daftar(); }

function pesan(t) { $("#pesan").textContent = t; $("#pesan").hidden = !t; }

async function muat() {
  try {
    const [dl, ri, hp] = await Promise.all([rpc("mf_daftar_lokasi"), rpc("mf_isian_ringkas"), rpc("mf_pic_hp")]);
    ringkasIsian = new Map(); for (const r of ri) ringkasIsian.set(r.lokasi_id, [...(ringkasIsian.get(r.lokasi_id) || []), r]);
    hpPic = hp || {};
    siapkan(dl);
    pesan("");
    gambar();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return location.replace("index.html");
    pesan(e.message);
  }
}

// ---- Ingatkan PIC: pesan WhatsApp berisi lokasi yang masih kurang dan jumlah per bagian kerja ----
const dasarForm = () => location.origin + location.pathname.replace(/[^/]*$/, "") + "form.html?k=";
function pesanPic(pic) {
  const kurang = lokasi.filter(l => l.pic.includes(pic) && l.t !== "lengkap" && l.bagian.some(b => b.pic === pic))
    .sort((a, b) => b.kurang - a.kurang || a.nama.localeCompare(b.nama, "id"));
  const teks = kurang.map((l, i) => {
    const r = rinci(l).baris.filter(x => x.pic.includes(pic) && x.kurang > 0);
    const rincian = r.map(x => `${x.bagian.join("/")} kurang ${x.kurang}`).join(", ");
    return `${i + 1}. ${l.nama}\n   ${l.t === "kosong" ? "BELUM ADA yang mengisi" : `Terisi ${l.isi} dari ${l.target}`}${rincian ? " (" + rincian + ")" : ""}\n   Link form: ${dasarForm()}${l.kode}`;
  }).join("\n\n");
  return { jumlah: kurang.length, teks: `Halo ${pic}, pengingat pengisian data karyawan.\n\nLokasi yang masih kurang (${kurang.length}):\n\n${teks}\n\nMohon dibantu mengingatkan karyawan agar segera mengisi form. Terima kasih.` };
}
function bukaIngat(pic) {
  const { jumlah, teks } = pesanPic(pic), hp = hpPic[pic] || "";
  $("#dialog").innerHTML = `<div class="ingat">
    <h3>Ingatkan PIC</h3>
    <p class="sub">${jumlah} lokasi belum lengkap<br>PIC: <b>${aman(pic)}</b> · WA ${hp ? aman(hp) : "<i>belum diisi</i>"}</p>
    <label>Nomor WhatsApp PIC <span class="baris-hp"><input id="hpPic" inputmode="tel" placeholder="mis. 0812xxxxxxx" value="${aman(hp)}"><button type="button" class="btn kecil" id="simpanHp">Simpan nomor</button></span></label>
    <textarea id="isiPesan" rows="12">${aman(teks)}</textarea>
    <p class="galat" id="galatIngat" role="alert"></p>
    <div class="kaki">
      <a class="btn" id="bukaWa" target="_blank" rel="noopener">Kirim WhatsApp</a>
      <button type="button" class="btn" id="salinPesan">Salin pesan</button>
      <button type="button" class="btn" id="tutupIngat">Tutup</button>
    </div></div>`;
  $("#dialog").dataset.pic = pic;
  aturWa();
  if (!$("#dialog").open) $("#dialog").showModal();
}
// Nomor diambil dari kotak isian; 08… diubah menjadi 628… seperti di database.
const nomorWa = () => $("#hpPic").value.replace(/\D/g, "").replace(/^0/, "62");
const aturWa = () => {
  const hp = nomorWa();
  $("#bukaWa").href = `https://wa.me/${hp}?text=${encodeURIComponent($("#isiPesan").value)}`;
};

const setPic = p => { fPic = fPic === p ? "" : p; gambar(); };
document.addEventListener("click", async e => {
  const ing = e.target.closest("[data-ingat]"); if (ing) { e.stopPropagation(); return bukaIngat(ing.dataset.ingat); }
  if (e.target.id === "bukaWa") {
    // Tautannya dibiarkan terbuka sendiri (tidak diblokir browser); nomor baru disimpan sambil jalan.
    const pic = $("#dialog").dataset.pic, hp = nomorWa();
    if (!/^62\d{8,13}$/.test(hp)) {
      e.preventDefault();
      $("#galatIngat").textContent = "Isi nomor WhatsApp PIC dulu.";
      return $("#hpPic").focus();
    }
    $("#galatIngat").textContent = "";
    if (hp !== hpPic[pic]) {
      try { await rpc("mf_atur_hp_pic", { p_nama: pic, p_hp: hp }); hpPic[pic] = hp; }
      catch (err) { $("#galatIngat").textContent = "Nomor belum tersimpan: " + err.message; }
    }
    return;
  }
  if (e.target.id === "tutupIngat") return $("#dialog").close();
  if (e.target.id === "salinPesan") {
    try { await navigator.clipboard.writeText($("#isiPesan").value); $("#galatIngat").textContent = ""; e.target.textContent = "Tersalin ✓"; }
    catch { $("#isiPesan").select(); $("#galatIngat").textContent = "Salin manual: teks sudah disorot, tekan Ctrl+C."; }
    return;
  }
  if (e.target.id === "simpanHp") {
    const pic = $("#dialog").dataset.pic;
    try { await rpc("mf_atur_hp_pic", { p_nama: pic, p_hp: $("#hpPic").value }); hpPic = await rpc("mf_pic_hp"); bukaIngat(pic); }
    catch (err) { $("#galatIngat").textContent = err.message; }
    return;
  }
  const c = e.target.closest("#picBar .picrow"); if (c) return setPic(c.dataset.p);
  const s = e.target.closest("#chips .rchip"); if (s) { status = s.dataset.s; return daftar(); }
  const k = e.target.closest("#top .toprow, #daftar .item");
  if (k) { pilih = Number(k.dataset.k); fPic = fPic; status = "semua"; $("#cari").value = ""; daftar();
    if (k.closest("#top")) $("#daftar").closest("section").scrollIntoView({ behavior: "smooth", block: "start" }); }
});
$("#cari").addEventListener("input", daftar);
document.addEventListener("input", e => { if (e.target.id === "isiPesan" || e.target.id === "hpPic") aturWa(); });
$("#rchips").addEventListener("change", e => { fPic = e.target.value; gambar(); });
$("#fPic").addEventListener("change", e => { fPic = e.target.value; gambar(); });
$("#keluar").addEventListener("click", async () => { await keluar(); location.replace("index.html"); });

if (sesi()) muat(); else location.replace("index.html");
