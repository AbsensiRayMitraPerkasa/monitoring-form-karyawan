// Menyusun dokumen PKWT (.docx) langsung di browser, tanpa pustaka tambahan.
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = b => (b.reduce((c, x) => CRC[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

// File ZIP tanpa pemadatan; .docx adalah ZIP berisi XML.
function buatZip(isi) { // [{ nama, data: Uint8Array }]
  const bagian = [], daftar = [];
  let posisi = 0;
  const kepala = (ukuran, tulis) => { const a = new Uint8Array(ukuran); tulis(new DataView(a.buffer)); return a; };
  for (const e of isi) {
    const nama = new TextEncoder().encode(e.nama), crc = crc32(e.data);
    const umum = (d, o) => {
      d.setUint16(o, 20, true); d.setUint16(o + 2, 0x0800, true);
      d.setUint32(o + 10, crc, true); d.setUint32(o + 14, e.data.length, true); d.setUint32(o + 18, e.data.length, true);
      d.setUint16(o + 22, nama.length, true);
    };
    daftar.push(kepala(46, d => { d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); umum(d, 6); d.setUint32(42, posisi, true); }), nama);
    bagian.push(kepala(30, d => { d.setUint32(0, 0x04034b50, true); umum(d, 4); }), nama, e.data);
    posisi += 30 + nama.length + e.data.length;
  }
  const pjDaftar = daftar.reduce((n, x) => n + x.length, 0);
  const penutup = kepala(22, d => {
    d.setUint32(0, 0x06054b50, true); d.setUint16(8, isi.length, true); d.setUint16(10, isi.length, true);
    d.setUint32(12, pjDaftar, true); d.setUint32(16, posisi, true);
  });
  const potongan = [...bagian, ...daftar, penutup];
  const hasil = new Uint8Array(potongan.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of potongan) { hasil.set(x, o); o += x.length; }
  return hasil;
}

const xml = t => String(t ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lolos = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Kata yang otomatis dicetak tebal (nama klien, jabatan, nama perusahaan, rujukan "Pasal N"); diatur per dokumen.
let OTOMATIS = null;

// Teks dengan **tebal**; tanda ** yang tidak berpasangan membuat sisa teks tebal.
function jalan(teks, tebal) {
  return String(teks ?? "").split("**").flatMap((seg, i) => {
    if (tebal || i % 2) return [[seg, true]];
    return OTOMATIS ? seg.split(OTOMATIS).map((s, j) => [s, j % 2 === 1]) : [[seg, false]];
  }).filter(([s]) => s !== "").map(([s, b]) =>
    `<w:r>${b ? "<w:rPr><w:b/></w:rPr>" : ""}${s.split("\t").map(x => `<w:t xml:space="preserve">${xml(x)}</w:t>`).join("<w:tab/>")}</w:r>`).join("");
}

// Paragraf: rata (both/center/left/right), tebal, garis bawah, menjorok (kiri/gantung dalam twips).
function p(teks, { rata = "both", tebal, garis, kiri = 0, gantung = 0, atas = 0, bawah = 40, tab, lanjut } = {}) {
  const ppr = (lanjut ? "<w:keepNext/>" : "") + (tab ? `<w:tabs>${tab.map(t => `<w:tab w:val="left" w:pos="${t}"/>`).join("")}</w:tabs>` : "") +
    `<w:spacing w:before="${atas}" w:after="${bawah}"/><w:ind w:left="${kiri}" w:hanging="${gantung}"/><w:jc w:val="${rata}"/>`;
  let isi = jalan(teks, tebal);
  if (garis) isi = isi.replace(/<w:rPr>/g, "<w:rPr><w:u w:val=\"single\"/>").replace(/<w:r><w:t/g, "<w:r><w:rPr><w:u w:val=\"single\"/></w:rPr><w:t");
  return `<w:p><w:pPr>${ppr}</w:pPr>${isi}</w:p>`;
}

// Teks dari web, satu baris satu paragraf:
//   "- " butir bernomor, "  - " butir huruf, "| a | b |" baris tabel (baris pertama tebal), lainnya paragraf biasa.
// Paragraf biasa mengulang penomoran. **tebal** berlaku di mana saja.
function butir(teks) {
  let nomor = 0, huruf = 0, sel = [];
  const hasil = [];
  const tutupTabel = () => {
    if (!sel.length) return;
    const kolom = Math.max(...sel.map(r => r.length)), lebar = Array(kolom).fill(Math.floor(8600 / kolom));
    hasil.push(tabel(sel.map((r, i) => Array.from({ length: kolom }, (_, k) =>
      p(r[k] ?? "", { rata: i === 0 ? "center" : "left", tebal: i === 0, bawah: 20 }))), lebar, true) + p("", { bawah: 40 }));
    sel = [];
  };
  for (const b of String(teks ?? "").split("\n").filter(b => b.trim())) {
    const t = b.match(/^\s*\|(.*)$/);
    if (t) { sel.push(t[1].replace(/\|\s*$/, "").split("|").map(x => x.trim())); continue; }
    tutupTabel();
    const m = b.match(/^(\s*)-\s+(.*)$/);
    if (!m) { nomor = huruf = 0; hasil.push(p(b.trim())); }
    else if (m[1]) hasil.push(p(`${"abcdefghijklmnopqrstuvwxyz"[huruf++ % 26]}.\t${m[2]}`, { kiri: 794, gantung: 397, tab: [794] }));
    else { huruf = 0; hasil.push(p(`${++nomor}.\t${m[2]}`, { kiri: 397, gantung: 397, tab: [397] })); }
  }
  tutupTabel();
  return hasil.join("");
}

function tabel(baris, lebar, garis) {
  const sisi = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map(s => `<w:${s} w:val="${garis ? "single" : "nil"}" w:sz="4"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${lebar.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${sisi}</w:tblBorders></w:tblPr>` +
    `<w:tblGrid>${lebar.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
    baris.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((sel, i) =>
      `<w:tc><w:tcPr><w:tcW w:w="${lebar[i]}" w:type="dxa"/></w:tcPr>${sel || p("")}</w:tc>`).join("")}</w:tr>`).join("") + "</w:tbl>";
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const KEPALA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const hubungan = daftar => `${KEPALA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  daftar.map(([id, jenis, target]) => `<Relationship Id="${id}" Type="${REL}${jenis}" Target="${target}"/>`).join("") + "</Relationships>";

const logoKop = (cx, cy) => `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logo"/>` +
  `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
  `<pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

// Urutan pasal; judul bawaan bisa diganti lewat aturan "judul_<kunci>". Pasal yang isinya kosong dilewati dan nomor menyesuaikan.
const PASAL = [
  ["umum", "KETENTUAN UMUM"], ["penugasan", "PENUGASAN DAN PENEMPATAN"], ["ruang_lingkup", "RUANG LINGKUP PEKERJAAN"],
  ["jangka", "JANGKA WAKTU"], ["tata_tertib", "TATA TERTIB DAN DISIPLIN KERJA"], ["kewajiban", "KEWAJIBAN DAN ATURAN BEKERJA"], ["sanksi", "KETENTUAN PEMBERIAN SANKSI"],
  ["phk", "PEMUTUSAN HUBUNGAN KERJA"], ["upah", "PENGUPAHAN / GAJI"], ["jam_kerja", "WAKTU KERJA"],
  ["seragam", "PAKAIAN DINAS"], ["penutup", "PENUTUP"],
];
const POSISI_KOP = "Excellent Service For Your Solution";

// isi: aturan PKWT; n: data satu karyawan dan surat. Teks aturan boleh memuat
// {KLIEN} {JABATAN} {GAJI} {MULAI} {SELESAI} {HARI} {TANGGAL} {BULAN} {TAHUN} dan **tebal**.
function buatPkwtDocx(isi, n, logo) {
  const nilai = {
    KLIEN: isi.klien, JABATAN: isi.jabatan, GAJI: isi.gaji, MULAI: n.mulai, SELESAI: n.selesai,
    HARI: n.hari, TANGGAL: n.tanggal, BULAN: n.bulan, TAHUN: n.tahun,
  };
  const t = Object.fromEntries(Object.entries(isi).map(([k, v]) =>
    [k, String(v ?? "").replace(/\{([A-Z]+)\}/g, (m, x) => x in nilai ? (nilai[x] ?? "") : m)]));
  for (const k of ["pembuka", "sepakat", "gaji", "tunjangan", "thr", "evaluasi", "umum", "penugasan", "ruang_lingkup", "tata_tertib",
    "sanksi", "phk", "jam_kerja", "seragam", "penutup", "kewajiban", "kontak", "klien", "jabatan", "kode", "tempat_ttd"]) t[k] ??= "";
  const kata = [t.klien, t.jabatan, "PT. RAY MITRA PERKASA"].filter(x => x && x.trim()).map(x => lolos(x.trim()));
  OTOMATIS = new RegExp(`(${[...kata, "Pasal\\s+\\d+"].join("|")})`, "g");

  // {PASAL_PHK} dan {PASAL_SERAGAM} mengikuti nomor pasal yang benar-benar dicetak.
  const terisi = k => k === "jangka" || (k === "upah" ? t.gaji + t.tunjangan + t.thr : t[k]).trim();
  const urutan = PASAL.map(([k]) => k).filter(terisi);
  for (const k of Object.keys(t)) t[k] = t[k].replace(/\{PASAL_(PHK|SERAGAM)\}/g, (m, x) => "Pasal " + (urutan.indexOf(x === "PHK" ? "phk" : "seragam") + 1));

  const judul = (no, nama) => p(`PASAL ${no}`, { rata: "center", tebal: true, atas: 200, bawah: 0, lanjut: true }) +
    p(nama, { rata: "center", tebal: true, bawah: 120, lanjut: true });
  const data = (label, v, tebal) => p(`${label}\t: ${v}`, { rata: "left", kiri: 3000, gantung: 2600, tab: [3000], bawah: 20, tebal });

  const sendiri = x => !/^\s*[-|]/.test(String(x).trim()); // teks yang memuat kalimat pengantar sendiri
  const upah = [t.gaji.trim() && `- Gaji pokok sebesar **${t.gaji.trim()}**.`, t.tunjangan, t.thr].filter(x => x && x.trim()).join("\n");
  const isiPasal = {
    umum: butir(t.umum), penugasan: butir(t.penugasan),
    ruang_lingkup: t.ruang_lingkup.trim()
      ? (sendiri(t.ruang_lingkup) ? "" : p(`Ruang lingkup pekerjaan sebagai ${t.jabatan} yang dimaksud dalam perjanjian ini meliputi:`)) + butir(t.ruang_lingkup) : "",
    jangka: butir(`- Kontrak kerja antara PIHAK PERTAMA dan PIHAK KEDUA berlaku terhitung mulai tanggal **${n.mulai}** sampai dengan **${n.selesai}**.\n${t.evaluasi}`),
    tata_tertib: butir(t.tata_tertib), kewajiban: butir(t.kewajiban), sanksi: butir(t.sanksi), phk: butir(t.phk),
    upah: upah ? (sendiri(upah) ? "" : p("PIHAK KEDUA diberikan upah/gaji sebagai berikut:")) + butir(upah) : "",
    jam_kerja: butir(t.jam_kerja), seragam: butir(t.seragam), penutup: butir(t.penutup),
  };
  const tampil = PASAL.filter(([k]) => isiPasal[k]);

  const ttd = (atas, nama, bawah) => p(atas, { rata: "center", tebal: true, bawah: 0 }) + p("", { bawah: 0 }).repeat(4) +
    p(nama, { rata: "center", tebal: true, bawah: 0 }) + p(bawah, { rata: "center", bawah: 0 });

  const pembuka = t.pembuka.trim() ||
    "Pada hari ini **{HARI}**, tanggal **{TANGGAL}** bulan **{BULAN}** tahun **{TAHUN}**, telah dibuat perjanjian kerja antara:";
  const sepakat = t.sepakat.trim() ||
    "**PIHAK PERTAMA** dan **PIHAK KEDUA** telah sama-sama sepakat untuk mengadakan suatu perjanjian kerja waktu tertentu, dalam rangka pelaksanaan kegiatan kerja sebagai {JABATAN} di {KLIEN}, dengan ketentuan sebagai berikut:";
  const sub = s => s.replace(/\{([A-Z]+)\}/g, (m, x) => x in nilai ? (nilai[x] ?? "") : m);

  const badan =
    p("PERJANJIAN KERJA WAKTU TERTENTU", { rata: "center", tebal: true, garis: true, bawah: 0 }) +
    p(`No. ${n.nomor}`, { rata: "center", tebal: true, bawah: 160 }) +
    p(sub(pembuka)) +
    p(`1.\t**${t.penanda_nama}**, bertindak sebagai ${t.penanda_jabatan} **PT. RAY MITRA PERKASA**, ${t.jenis_usaha}, yang berkedudukan di ${t.alamat_perusahaan}, selanjutnya disebut sebagai **PIHAK PERTAMA**.`, { kiri: 397, gantung: 397, tab: [397] }) +
    p("2.", { rata: "left", bawah: 0 }) +
    data("Nama", n.nama, true) + data("No. KTP", n.nik) + data("Tempat / Tgl. lahir", `${n.tempatLahir}, ${n.tanggalLahir}`) +
    data("Jenis kelamin", n.kelamin) + data("Jabatan", t.jabatan, true) + data("Alamat", n.alamat) +
    p("Dalam hal ini bertindak untuk dan atas nama dirinya sendiri, selanjutnya disebut sebagai **PIHAK KEDUA**.", { kiri: 397, atas: 80 }) +
    p(sub(t.alamat_klien?.trim() ? sepakat.replace("{KLIEN}", "{KLIEN}, " + t.alamat_klien.trim()) : sepakat)) +
    tampil.map(([k, nama], i) => judul(i + 1, t["judul_" + k]?.trim() || nama) + isiPasal[k]).join("") +
    p(`Ditandatangani di : ${t.tempat_ttd}`, { rata: "left", atas: 240, bawah: 0, lanjut: true }) +
    p(`Pada tanggal : ${n.tanggalSurat}`, { rata: "left", bawah: 160, lanjut: true }) +
    tabel([[ttd("PIHAK PERTAMA", t.penanda_nama, t.penanda_jabatan), ttd("PIHAK KEDUA", n.nama, t.jabatan)]], [4500, 4500]) +
    `<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>` +
    `<w:pgSz w:w="11907" w:h="16840"/><w:pgMar w:top="2100" w:right="1247" w:bottom="1900" w:left="1247" w:header="454" w:footer="454" w:gutter="0"/></w:sectPr>`;

  // Kop: logo dan semboyan di atas; alamat kantor dan kotak paraf di bawah.
  const kop = tabel([[logoKop(1800000, 720000), p(POSISI_KOP, { rata: "right", tebal: true, bawah: 0 })]], [3300, 6100]) +
    `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1"/></w:pBdr><w:spacing w:after="0"/></w:pPr></w:p>`;
  const alamatKop = String(t.kontak).split("\n").filter(b => b.trim()).map(b => p(b, { rata: "center", bawah: 0 })).join("");
  const paraf = tabel([[p("Paraf Pihak Pertama", { rata: "center", bawah: 360 }), p("Paraf Pihak Kedua", { rata: "center", bawah: 360 })]], [2200, 2200], true) +
    `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="8" w:space="1"/></w:pBdr><w:spacing w:before="60" w:after="0"/></w:pPr></w:p>` + alamatKop;

  const teks = s => new TextEncoder().encode(s);
  const tipe = nama => `application/vnd.openxmlformats-officedocument.wordprocessingml.${nama}+xml`;
  return buatZip([
    { nama: "[Content_Types].xml", data: teks(`${KEPALA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>` +
      `<Override PartName="/word/document.xml" ContentType="${tipe("document.main")}"/><Override PartName="/word/styles.xml" ContentType="${tipe("styles")}"/><Override PartName="/word/header1.xml" ContentType="${tipe("header")}"/><Override PartName="/word/footer1.xml" ContentType="${tipe("footer")}"/></Types>`) },
    { nama: "_rels/.rels", data: teks(hubungan([["rId1", "officeDocument", "word/document.xml"]])) },
    { nama: "word/_rels/document.xml.rels", data: teks(hubungan([["rId1", "styles", "styles.xml"], ["rId2", "header", "header1.xml"], ["rId3", "footer", "footer1.xml"]])) },
    { nama: "word/styles.xml", data: teks(`${KEPALA}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`) },
    { nama: "word/document.xml", data: teks(`${KEPALA}<w:document ${NS}><w:body>${badan}</w:body></w:document>`) },
    { nama: "word/header1.xml", data: teks(`${KEPALA}<w:hdr ${NS}>${kop}</w:hdr>`) },
    { nama: "word/footer1.xml", data: teks(`${KEPALA}<w:ftr ${NS}>${paraf}</w:ftr>`) },
    { nama: "word/_rels/header1.xml.rels", data: teks(hubungan([["rId1", "image", "media/logo.png"]])) },
    { nama: "word/media/logo.png", data: logo },
  ]);
}
