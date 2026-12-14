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

// Paragraf: rata (both/center/left/right), tebal, menjorok (kiri/gantung dalam twips).
function p(teks, { rata = "both", tebal, kiri = 0, gantung = 0, atas = 0, bawah = 40, tab, lanjut } = {}) {
  const ppr = (lanjut ? "<w:keepNext/>" : "") + (tab ? `<w:tabs>${tab.map(t => `<w:tab w:val="left" w:pos="${t}"/>`).join("")}</w:tabs>` : "") +
    `<w:spacing w:before="${atas}" w:after="${bawah}"/><w:ind w:left="${kiri}" w:hanging="${gantung}"/><w:jc w:val="${rata}"/>`;
  const isi = String(teks ?? "").split("\t").map(s => `<w:t xml:space="preserve">${xml(s)}</w:t>`).join("<w:tab/>");
  return `<w:p><w:pPr>${ppr}</w:pPr><w:r>${tebal ? "<w:rPr><w:b/></w:rPr>" : ""}${isi}</w:r></w:p>`;
}

// Teks dari web: "- " menjadi butir bernomor, "  - " butir huruf, baris lain paragraf biasa.
function butir(teks) {
  let nomor = 0, huruf = 0;
  return String(teks ?? "").split("\n").filter(b => b.trim()).map(b => {
    const m = b.match(/^(\s*)-\s+(.*)$/);
    if (!m) return p(b.trim());
    if (m[1]) return p(`${"abcdefghijklmnopqrstuvwxyz"[huruf++ % 26]}.\t${m[2]}`, { kiri: 794, gantung: 397, tab: [794] });
    huruf = 0;
    return p(`${++nomor}.\t${m[2]}`, { kiri: 397, gantung: 397, tab: [397] });
  }).join("");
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

// isi: aturan PKWT (teks boleh memuat {KLIEN} dan {JABATAN}); n: data satu karyawan dan surat.
function buatPkwtDocx(isi, n, logo) {
  const nilai = { KLIEN: isi.klien, JABATAN: isi.jabatan };
  const t = Object.fromEntries(Object.entries(isi).map(([k, v]) =>
    [k, String(v ?? "").replace(/\{(KLIEN|JABATAN)\}/g, (_, x) => nilai[x] ?? "")]));
  const judul = (no, nama) => p(`PASAL ${no}`, { rata: "center", tebal: true, atas: 200, bawah: 0, lanjut: true }) +
    p(nama, { rata: "center", tebal: true, bawah: 120, lanjut: true });
  const data = (label, v) => p(`${label}\t: ${v}`, { rata: "left", kiri: 3000, gantung: 2600, tab: [3000], bawah: 20 });

  const pasal = [
    ["KETENTUAN UMUM", butir(t.umum)],
    ["PENUGASAN DAN PENEMPATAN", butir(t.penugasan)],
    ["RUANG LINGKUP PEKERJAAN", p(`Ruang lingkup pekerjaan sebagai ${t.jabatan} meliputi:`) + butir(t.ruang_lingkup)],
    ["JANGKA WAKTU", p(`Perjanjian kerja ini berlaku terhitung mulai tanggal ${n.mulai} sampai dengan tanggal ${n.selesai}.`) + butir(t.evaluasi)],
    ["TATA TERTIB DAN DISIPLIN KERJA", butir(t.tata_tertib)],
    ["SANKSI", butir(t.sanksi)],
    ["PEMUTUSAN HUBUNGAN KERJA", butir(t.phk)],
    ["PENGUPAHAN DAN TUNJANGAN", p(`PIHAK KEDUA diberikan upah/gaji pokok sebesar ${t.gaji}.`) + butir([t.tunjangan, t.thr].join("\n"))],
    ["WAKTU KERJA", butir(t.jam_kerja)],
    ["PAKAIAN DINAS", butir(t.seragam)],
    ["PENUTUP", butir(t.penutup)],
  ];

  const ttd = (atas, nama, bawah) => p(atas, { rata: "center", tebal: true, bawah: 0 }) + p("", { bawah: 0 }).repeat(4) +
    p(nama, { rata: "center", tebal: true, bawah: 0 }) + p(bawah, { rata: "center", bawah: 0 });

  const badan =
    p("PERJANJIAN KERJA WAKTU TERTENTU", { rata: "center", tebal: true, bawah: 0 }) +
    p(`No. ${n.nomor}/RAYMP/PKWT/${t.kode}/${n.tahun}`, { rata: "center", bawah: 160 }) +
    p(`Pada hari ini ${n.hari}, tanggal ${n.tanggal} bulan ${n.bulan} tahun ${n.tahun}, telah dibuat perjanjian kerja antara:`) +
    p(`1.\t${t.penanda_nama}, bertindak sebagai ${t.penanda_jabatan} PT. RAY MITRA PERKASA, ${t.jenis_usaha}, yang berkedudukan di ${t.alamat_perusahaan}, selanjutnya disebut sebagai PIHAK PERTAMA.`, { kiri: 397, gantung: 397, tab: [397] }) +
    p("2.", { rata: "left", bawah: 0 }) +
    data("Nama", n.nama) + data("No. KTP", n.nik) + data("Tempat / Tgl. lahir", `${n.tempatLahir}, ${n.tanggalLahir}`) +
    data("Jenis kelamin", n.kelamin) + data("Jabatan", t.jabatan) + data("Alamat", n.alamat) +
    p("Dalam hal ini bertindak untuk dan atas nama dirinya sendiri, selanjutnya disebut sebagai PIHAK KEDUA.", { kiri: 397, atas: 80 }) +
    p(`PIHAK PERTAMA dan PIHAK KEDUA sepakat mengadakan perjanjian kerja waktu tertentu dalam rangka pelaksanaan pekerjaan sebagai ${t.jabatan} di ${t.klien}, dengan ketentuan sebagai berikut:`) +
    pasal.map(([nama, isiPasal], i) => judul(i + 1, nama) + isiPasal).join("") +
    p(`Ditandatangani di : ${t.tempat_ttd}`, { rata: "left", atas: 240, bawah: 0, lanjut: true }) +
    p(`Pada tanggal : ${n.tanggalSurat}`, { rata: "left", bawah: 160, lanjut: true }) +
    tabel([[ttd("PIHAK PERTAMA", t.penanda_nama, t.penanda_jabatan), ttd("PIHAK KEDUA", n.nama, t.jabatan)]], [4500, 4500]) +
    `<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>` +
    `<w:pgSz w:w="11907" w:h="16840"/><w:pgMar w:top="2100" w:right="1247" w:bottom="1700" w:left="1247" w:header="454" w:footer="454" w:gutter="0"/></w:sectPr>`;

  const alamatKop = String(t.kontak).split("\n").map(b => p(b, { rata: "right", bawah: 0 })).join("");
  const kop = tabel([[logoKop(1800000, 720000), alamatKop]], [3300, 6100]) +
    `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1"/></w:pBdr><w:spacing w:after="0"/></w:pPr></w:p>`;
  const paraf = tabel([[p("Paraf Pihak Pertama", { rata: "center", bawah: 360 }), p("Paraf Pihak Kedua", { rata: "center", bawah: 360 })]], [2200, 2200], true) + p("", { bawah: 0 });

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
