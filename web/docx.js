// Mengisi penanda seperti {NAMA} di file Word (.docx) langsung di browser, tanpa pustaka tambahan.
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = b => (b.reduce((c, x) => CRC[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function bacaZip(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let akhir = b.length - 22;
  while (akhir >= 0 && d.getUint32(akhir, true) !== 0x06054b50) akhir--;
  if (akhir < 0) throw new Error("File itu bukan file Word (.docx).");
  let p = d.getUint32(akhir + 16, true);
  return Array.from({ length: d.getUint16(akhir + 10, true) }, () => {
    const metode = d.getUint16(p + 10, true), crc = d.getUint32(p + 16, true);
    const padat = d.getUint32(p + 20, true), asli = d.getUint32(p + 24, true);
    const pjNama = d.getUint16(p + 28, true), lokal = d.getUint32(p + 42, true);
    const nama = new TextDecoder().decode(b.subarray(p + 46, p + 46 + pjNama));
    const mulai = lokal + 30 + d.getUint16(lokal + 26, true) + d.getUint16(lokal + 28, true);
    p += 46 + pjNama + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    return { nama, metode, crc, asli, data: b.subarray(mulai, mulai + padat) };
  });
}

function buatZip(isi) {
  const bagian = [], daftar = [];
  let posisi = 0;
  const kepala = (ukuran, tulis) => { const a = new Uint8Array(ukuran); tulis(new DataView(a.buffer)); return a; };
  for (const e of isi) {
    const nama = new TextEncoder().encode(e.nama);
    // isian bersama kepala lokal dan daftar pusat: versi, penanda UTF-8, metode, CRC, ukuran
    const umum = (d, o) => {
      d.setUint16(o, 20, true); d.setUint16(o + 2, 0x0800, true); d.setUint16(o + 4, e.metode, true);
      d.setUint32(o + 10, e.crc, true); d.setUint32(o + 14, e.data.length, true); d.setUint32(o + 18, e.asli, true);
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
  return sambung([...bagian, ...daftar, penutup]);
}

// Menyambung potongan menjadi satu larik byte.
function sambung(potongan) {
  const hasil = new Uint8Array(potongan.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of potongan) { hasil.set(x, o); o += x.length; }
  return hasil;
}

const berkas = (nama, data) => ({ nama, metode: 0, crc: crc32(data), asli: data.length, data });

const bongkar = async e => e.metode === 0 ? e.data : new Uint8Array(await new Response(
  new Blob([e.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());

// Penanda bisa terpotong-potong di beberapa bagian teks Word, jadi dicari per paragraf.
function isiXml(xml, nilai, takDikenal) {
  const dok = new DOMParser().parseFromString(xml, "application/xml");
  for (const p of dok.getElementsByTagNameNS(W_NS, "p")) {
    const t = [...p.getElementsByTagNameNS(W_NS, "t")];
    const teks = t.map(x => x.textContent).join("");
    for (const m of [...teks.matchAll(/\{([A-Z_]+)\}/g)].reverse()) {
      if (!(m[1] in nilai)) { takDikenal.add(m[0]); continue; }
      const awal = m.index, akhir = awal + m[0].length;
      let o = 0, sudah = false;
      for (const el of t) {
        const s = el.textContent, a = o, z = o + s.length;
        o = z;
        if (z <= awal || a >= akhir) continue;
        el.textContent = s.slice(0, Math.max(0, awal - a)) + (sudah ? "" : nilai[m[1]]) + s.slice(Math.max(0, akhir - a));
        el.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        sudah = true;
      }
    }
  }
  return new XMLSerializer().serializeToString(dok);
}

async function isiDocx(templat, nilai, takDikenal = new Set()) {
  const hasil = [];
  for (const e of bacaZip(templat)) {
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/.test(e.nama)) { hasil.push(e); continue; }
    const xml = new TextDecoder().decode(await bongkar(e));
    hasil.push(berkas(e.nama, new TextEncoder().encode(isiXml(xml, nilai, takDikenal))));
  }
  return buatZip(hasil);
}
