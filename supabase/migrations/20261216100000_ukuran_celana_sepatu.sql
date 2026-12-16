-- Celana: tambah 46, 48, 50. Sepatu: hanya 37-45 (36, 46, 47 dihapus).
alter table monitoring_form.isian drop constraint cek_ukuran_celana;
alter table monitoring_form.isian add constraint cek_ukuran_celana
  check (celana in ('30', '32', '34', '36', '38', '40', '42', '44', '46', '48', '50'));
alter table monitoring_form.isian drop constraint cek_ukuran_sepatu;
alter table monitoring_form.isian add constraint cek_ukuran_sepatu check (sepatu ~ '^(3[7-9]|4[0-5])$');
