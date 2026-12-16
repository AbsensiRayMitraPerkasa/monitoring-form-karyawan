-- Form karyawan tanpa login. NIK tetap unik; berkas masuk ke folder acak milik isian yang baru dikirim.
create or replace function monitoring_form.isi_folder() returns trigger language plpgsql set search_path = '' as $$
begin
  new.folder := gen_random_uuid()::text; -- tidak bisa ditebak orang lain
  return new;
end $$;

grant execute on function public.mf_kirim_isian(text, jsonb), public.mf_nik_terpakai(text) to anon;
create or replace function public.mf_kirim_isian(p_kode text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare l monitoring_form.lokasi; v monitoring_form.isian; v_salah text; v_folder text;
begin
  select * into l from monitoring_form.lokasi where kode = p_kode and aktif;
  if not found then raise exception 'Link form ini tidak berlaku.'; end if;
  v := monitoring_form.rapikan(p_data, l.divisi);
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, tempat_lahir, tgl_lahir, kelamin, nikah, agama,
    alamat, hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu, akun, akun_email, uji)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.tempat_lahir, v.tgl_lahir, v.kelamin, v.nikah, v.agama,
    v.alamat, v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu,
    auth.uid(), auth.jwt() ->> 'email', monitoring_form.dikecualikan())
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

drop policy "karyawan unggah berkas sendiri" on storage.objects;
drop function public.mf_boleh_unggah();
create function public.mf_boleh_unggah(p_jalur text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_jalur ~ '^[0-9a-f-]{36}/(ktp|fotokk|pasfoto|cv|lamaran|ijazah)\.(jpg|png|pdf)$'
     and exists (select 1 from monitoring_form.isian
                  where folder = split_part(p_jalur, '/', 1) and dibuat > now() - interval '1 hour')
$$;
revoke execute on function public.mf_boleh_unggah(text) from public;
grant execute on function public.mf_boleh_unggah(text) to anon, authenticated;
create policy "karyawan unggah berkas isian baru" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'dokumen-karyawan' and public.mf_boleh_unggah(name));
