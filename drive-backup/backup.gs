// Backup foto dan dokumen karyawan ke Google Drive. Pasang di script.google.com, lalu jalankan fungsi "pasang" sekali.
// KUNCI jangan disimpan di repo (publik).
const KUNCI = 'ISI_KUNCI';
const ALAMAT = 'https://mitppkxsceonlicrnfvg.supabase.co/functions/v1/backup-berkas';
const FOLDER_INDUK = '1nLJzqUJIwaljzhx0llTzgBwJ8ZNNgXK7'; // RAY-DATA KARYAWAN 2027 > CLIENT LAMA
const SUBFOLDER = {
  pasfoto: 'PAS FOTO KARYAWAN', ktp: 'FOTO KTP', fotokk: 'FOTO KARTU KELUARGA',
  cv: 'CV', lamaran: 'SURAT LAMARAN', ijazah: 'IJAZAH TERAKHIR',
  kta: 'FOTO KTA', skck: 'SKCK', sehat: 'SURAT KETERANGAN SEHAT', gadapratama: 'SERTIFIKAT GADA PRATAMA',
  gadamadya: 'SERTIFIKAT GADA MADYA', gadautama: 'SERTIFIKAT GADA UTAMA',
  lainsatu: 'SERTIFIKAT LAIN 1', laindua: 'SERTIFIKAT LAIN 2', laintiga: 'SERTIFIKAT LAIN 3'
};

function pasang() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t)); // hanya pemicu proyek skrip ini
  ScriptApp.newTrigger('backup').timeBased().everyMinutes(10).create();
  PropertiesService.getScriptProperties().deleteProperty('terakhir'); // periksa ulang semua; yang sudah tersalin dilewati
  backup();
}

function backup() {
  const kunciJalan = LockService.getScriptLock();
  if (!kunciJalan.tryLock(0)) return; // putaran sebelumnya belum selesai
  const simpan = PropertiesService.getScriptProperties();
  const mulai = Date.now();
  const terakhir = simpan.getProperty('terakhir') || '1970-01-01T00:00:00Z';
  // Mundur 10 menit agar unggahan yang selesai berdekatan tidak terlewat; yang sudah ada dilewati.
  let sejak = new Date(Math.max(0, new Date(terakhir).getTime() - 600000)).toISOString();
  let jalur = '', baru = 0;
  while (Date.now() - mulai < 270000) {
    const res = UrlFetchApp.fetch(ALAMAT, {
      method: 'post', contentType: 'application/json', headers: { 'x-kunci': KUNCI },
      payload: JSON.stringify({ sejak: sejak, jalur: jalur }), muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) throw new Error(res.getResponseCode() + ' ' + res.getContentText());
    const daftar = JSON.parse(res.getContentText()).berkas;
    if (!daftar.length) break;
    for (const b of daftar) {
      if (salin(b)) baru++;
      sejak = b.diubah;
      jalur = b.jalur;
      if (new Date(b.diubah) > new Date(simpan.getProperty('terakhir') || 0)) simpan.setProperty('terakhir', b.diubah);
      if (Date.now() - mulai >= 270000) break;
    }
  }
  console.log('Berkas baru disalin: ' + baru);
}

const bersih = t => String(t).replace(/[\\\/:*?"<>|]+/g, '-').trim();
function folderDi(induk, nama) {
  const ada = induk.getFoldersByName(nama);
  return ada.hasNext() ? ada.next() : induk.createFolder(nama);
}

function salin(b) {
  if (!SUBFOLDER[b.jenis]) return false;
  const folder = folderDi(folderDi(DriveApp.getFolderById(FOLDER_INDUK), bersih(b.lokasi)), SUBFOLDER[b.jenis]);
  const ext = b.jalur.split('.').pop();
  const nama = bersih(b.nama + ' - ' + b.nik) + '.' + ext;
  const tanda = b.jalur + '|' + b.diubah;
  const sama = folder.getFilesByName(nama);
  const lama = [];
  while (sama.hasNext()) {
    const f = sama.next();
    if (f.getDescription() === tanda) return false; // sudah disalin
    lama.push(f);
  }
  const blob = UrlFetchApp.fetch(b.url).getBlob().setName(nama);
  // Versi sebelumnya tidak dihapus, hanya diberi tanda "lama".
  const cap = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HHmm');
  lama.forEach(f => f.setName(bersih(b.nama + ' - ' + b.nik) + ' (lama ' + cap + ').' + ext));
  folder.createFile(blob).setDescription(tanda);
  return true;
}
