# Monitoring Form Data Karyawan

Aplikasi web untuk pengisian data karyawan per lokasi dan pemantauan kelengkapannya.

## Alur
1. Karyawan mengisi form di web.
2. Data isian disimpan di Supabase.
3. Foto disimpan di Google Drive, satu folder per lokasi.
4. Admin melihat salinan data di Google Sheet (diperbarui oleh Apps Script, satu arah).

## Status per lokasi (usulan)
| Status | Arti |
|---|---|
| Belum mengisi | belum ada isian |
| Masih proses | ada draf yang belum dikirim |
| Sebagian | isian terkirim kurang dari jumlah anggota |
| Lengkap | isian terkirim sama dengan jumlah anggota |

## Isi repo
| Folder | Isi |
|---|---|
| `web/` | super admin dengan login (`index.html`) dan form karyawan (`form.html?k=...`), daftar isian per lokasi (`isian.html`); foto belum disimpan |
| `supabase/migrations/` | struktur database |
| `apps-script/` | jembatan ke Google Drive dan Sheet (belum dibuat) |

## Aturan
- Jangan menyimpan data karyawan, data klien, atau foto di repo ini.
- Jangan menyimpan kunci `secret` / `service_role` atau password database.

## Akses
Super admin hanya untuk akun yang terdaftar di `monitoring_form.admin`. Data klien tidak ada di repo.
