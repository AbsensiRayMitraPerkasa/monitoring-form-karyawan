-- Satu HP satu orang: HP menyimpan token acak miliknya, dipakai melihat dan mengubah isiannya (NIK tetap).
alter table monitoring_form.isian add column token uuid unique;

-- Token dibuat di HP dan ikut terkirim di p_data (rapikan sudah mengisinya ke v.token).
create or replace function public.mf_kirim_isian(p_kode text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare l monitoring_form.lokasi; v monitoring_form.isian; v_salah text; v_folder text;
begin
  select * into l from monitoring_form.lokasi where kode = p_kode and aktif;
  if not found then raise exception 'Link form ini tidak berlaku.'; end if;
  v := monitoring_form.rapikan(p_data, l.divisi);
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, tempat_lahir, tgl_lahir, kelamin, nikah, agama,
    alamat, hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu, akun, akun_email, uji, token)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.tempat_lahir, v.tgl_lahir, v.kelamin, v.nikah, v.agama,
    v.alamat, v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu,
    auth.uid(), auth.jwt() ->> 'email', monitoring_form.dikecualikan(), v.token)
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

-- Data milik HP ini, atau null bila sudah dihapus admin.
create function public.mf_isian_saya(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lokasi', l.nama, 'divisi_pilihan', l.divisi, 'folder', i.folder,
    'data', to_jsonb(i) - array['id','lokasi_id','akun','akun_email','uji','token','folder','dibuat','diubah'],
    'berkas', (select coalesce(jsonb_agg(distinct substring(o.name from '/([a-z]+)')), '[]'::jsonb)
                 from storage.objects o where o.bucket_id = 'dokumen-karyawan' and o.name like i.folder || '/%'))
  from monitoring_form.isian i join monitoring_form.lokasi l on l.id = i.lokasi_id
  where i.token = p_token
$$;

-- Ubah isian sendiri. NIK, lokasi, dan folder berkas tidak berubah.
create function public.mf_ubah_isian_saya(p_token uuid, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare i monitoring_form.isian; l monitoring_form.lokasi; v monitoring_form.isian; v_salah text;
begin
  select * into i from monitoring_form.isian where token = p_token;
  if not found then raise exception 'Data tidak ditemukan. Muat ulang halaman ini.'; end if;
  select * into l from monitoring_form.lokasi where id = i.lokasi_id;
  v := monitoring_form.rapikan(p_data, l.divisi);
  update monitoring_form.isian set bagian = v.bagian, divisi = v.divisi, kontrak = v.kontrak, nama = v.nama,
    tempat_lahir = v.tempat_lahir, tgl_lahir = v.tgl_lahir, kelamin = v.kelamin, nikah = v.nikah, agama = v.agama,
    alamat = v.alamat, hp = v.hp, email = v.email, kk = v.kk, ibu = v.ibu, bank = v.bank, rekening = v.rekening,
    pemilik = v.pemilik, baju = v.baju, celana = v.celana, sepatu = v.sepatu, diubah = now()
  where id = i.id;
  return i.folder;
exception
  when check_violation then
    get stacked diagnostics v_salah = constraint_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
  when not_null_violation then
    get stacked diagnostics v_salah = column_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
end $$;

revoke execute on function public.mf_isian_saya(uuid), public.mf_ubah_isian_saya(uuid, jsonb) from public;
grant execute on function public.mf_isian_saya(uuid), public.mf_ubah_isian_saya(uuid, jsonb) to anon, authenticated;

-- Berkas pengganti diunggah sebagai nama baru <jenis>-<waktu>, jadi karyawan tetap hanya boleh menambah.
create or replace function public.mf_boleh_unggah(p_jalur text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_jalur ~ '^[0-9a-f-]{36}/(ktp|fotokk|pasfoto|cv|lamaran|ijazah)(-[0-9]{13})?\.(jpg|png|pdf)$'
     and exists (select 1 from monitoring_form.isian
                  where folder = split_part(p_jalur, '/', 1) and coalesce(diubah, dibuat) > now() - interval '1 hour')
     and (select count(*) from storage.objects
           where bucket_id = 'dokumen-karyawan' and name like split_part(p_jalur, '/', 1) || '/%') < 40
$$;
