-- Isian ganda hanya dicek dari NIK. Satu akun Google boleh mengirim beberapa isian (NIK berbeda).
drop index monitoring_form.isian_akun;
drop index monitoring_form.isian_nik;
create unique index isian_nik on monitoring_form.isian (nik); -- berlaku juga untuk isian uji

-- Berkas dipisah per isian. Baris lama tetap menunjuk ke folder lamanya.
alter table monitoring_form.isian add column folder text;
update monitoring_form.isian set folder = coalesce(akun::text, 'isian-' || id);

create function monitoring_form.isi_folder() returns trigger language plpgsql set search_path = '' as $$
begin
  new.folder := coalesce(new.akun::text || '/' || new.id, 'isian-' || new.id);
  return new;
end $$;
create trigger isi_folder before insert on monitoring_form.isian
  for each row execute function monitoring_form.isi_folder();

-- Mengembalikan folder berkas isian yang baru dikirim.
drop function public.mf_kirim_isian(text, jsonb);
create function public.mf_kirim_isian(p_kode text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare l monitoring_form.lokasi; v monitoring_form.isian; v_salah text; v_folder text;
  v_akun uuid := auth.uid(); v_uji boolean := monitoring_form.dikecualikan();
begin
  if v_akun is null then raise exception 'Masuk dengan Google dulu.'; end if;
  select * into l from monitoring_form.lokasi where kode = p_kode and aktif;
  if not found then raise exception 'Link form ini tidak berlaku.'; end if;
  v := monitoring_form.rapikan(p_data, l.divisi);
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, tempat_lahir, tgl_lahir, kelamin, nikah, agama,
    alamat, hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu, akun, akun_email, uji)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.tempat_lahir, v.tgl_lahir, v.kelamin, v.nikah, v.agama,
    v.alamat, v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu,
    v_akun, auth.jwt() ->> 'email', v_uji)
  returning folder into v_folder;
  return v_folder;
exception
  when unique_violation then
    raise exception 'NIK Anda sudah terdaftar. Hubungi admin untuk informasi lebih lanjut.';
  when check_violation then
    get stacked diagnostics v_salah = constraint_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
  when not_null_violation then
    get stacked diagnostics v_salah = column_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
end $$;
revoke execute on function public.mf_kirim_isian(text, jsonb) from public, anon;
grant execute on function public.mf_kirim_isian(text, jsonb) to authenticated;

-- Cek NIK sejak langkah pertama, agar karyawan tidak mengisi sampai akhir lalu ditolak.
create function public.mf_nik_terpakai(p_nik text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from monitoring_form.isian where nik = p_nik) $$;
revoke execute on function public.mf_nik_terpakai(text) from public, anon;
grant execute on function public.mf_nik_terpakai(text) to authenticated;

-- Halaman form versi lama (masih tersimpan di HP) tidak lagi memblokir akun.
create or replace function public.mf_sudah_isi() returns boolean
language sql stable set search_path = '' as $$ select false $$;
