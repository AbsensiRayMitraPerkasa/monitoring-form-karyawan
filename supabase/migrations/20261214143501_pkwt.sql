-- Tempat dan tanggal lahir (dibutuhkan PKWT) serta template PKWT per lokasi dan bagian kerja.
alter table monitoring_form.isian
  add column tempat_lahir text constraint cek_tempat_lahir check (length(tempat_lahir) <= 80),
  add column tgl_lahir date constraint cek_tanggal_lahir check (tgl_lahir between '1930-01-01' and '2015-12-31');

create or replace function public.mf_kirim_isian(p_kode text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare l monitoring_form.lokasi; v monitoring_form.isian; v_salah text; v_akun uuid := auth.uid(); v_uji boolean := monitoring_form.dikecualikan();
begin
  if v_akun is null then raise exception 'Masuk dengan Google dulu.'; end if;
  select * into l from monitoring_form.lokasi where kode = p_kode and aktif;
  if not found then raise exception 'Link form ini tidak berlaku.'; end if;
  if not v_uji and exists (select 1 from monitoring_form.isian where akun = v_akun) then
    raise exception 'Email Anda sudah dipakai mengisi form. Hubungi admin untuk informasi lebih lanjut.';
  end if;
  v := monitoring_form.rapikan(p_data, l.divisi);
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, tempat_lahir, tgl_lahir, kelamin, nikah, agama,
    alamat, hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu, akun, akun_email, uji)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.tempat_lahir, v.tgl_lahir, v.kelamin, v.nikah, v.agama,
    v.alamat, v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu,
    v_akun, auth.jwt() ->> 'email', v_uji);
exception
  when unique_violation then
    get stacked diagnostics v_salah = constraint_name;
    if v_salah = 'isian_akun' then
      raise exception 'Email Anda sudah dipakai mengisi form. Hubungi admin untuk informasi lebih lanjut.';
    end if;
    raise exception 'NIK Anda sudah terdaftar. Hubungi admin untuk informasi lebih lanjut.';
  when check_violation then
    get stacked diagnostics v_salah = constraint_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
  when not_null_violation then
    get stacked diagnostics v_salah = column_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
end $$;

create or replace function public.mf_simpan_isian(p_id bigint, p_data jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare v monitoring_form.isian; v_divisi text[]; v_salah text;
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  select l.divisi into v_divisi from monitoring_form.isian i
    join monitoring_form.lokasi l on l.id = i.lokasi_id where i.id = p_id;
  if not found then raise exception 'Isian tidak ditemukan.'; end if;
  v := monitoring_form.rapikan(p_data, v_divisi);
  update monitoring_form.isian set bagian = v.bagian, divisi = v.divisi, kontrak = v.kontrak, nama = v.nama,
    tempat_lahir = v.tempat_lahir, tgl_lahir = v.tgl_lahir,
    kelamin = v.kelamin, nikah = v.nikah, agama = v.agama, alamat = v.alamat, hp = v.hp, email = v.email,
    nik = v.nik, kk = v.kk, ibu = v.ibu, bank = v.bank, rekening = v.rekening, pemilik = v.pemilik,
    baju = v.baju, celana = v.celana, sepatu = v.sepatu, diubah = now()
  where id = p_id;
exception
  when unique_violation then
    raise exception 'NIK itu sudah dipakai isian lain.';
  when check_violation then
    get stacked diagnostics v_salah = constraint_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
  when not_null_violation then
    get stacked diagnostics v_salah = column_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
end $$;

-- File Word template disimpan sebagai base64; hanya admin (dijaga RLS).
create table monitoring_form.templat_pkwt (
  lokasi_id integer not null references monitoring_form.lokasi(id) on delete cascade,
  bagian text not null,
  nama_file text not null,
  isi text not null check (length(isi) < 3000000),
  diubah timestamptz not null default now(),
  primary key (lokasi_id, bagian)
);
alter table monitoring_form.templat_pkwt enable row level security;
revoke all on monitoring_form.templat_pkwt from anon, authenticated;
grant select, insert, update, delete on monitoring_form.templat_pkwt to authenticated;
create policy admin_semua on monitoring_form.templat_pkwt for all to authenticated
  using ((select monitoring_form.is_admin())) with check ((select monitoring_form.is_admin()));

create function public.mf_daftar_templat() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('lokasi_id', t.lokasi_id, 'lokasi', l.nama, 'bagian', t.bagian,
    'nama_file', t.nama_file) order by l.nama, t.bagian), '[]'::jsonb)
  from monitoring_form.templat_pkwt t join monitoring_form.lokasi l on l.id = t.lokasi_id $$;

create function public.mf_ambil_templat(p_lokasi_id integer, p_bagian text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('nama_file', nama_file, 'isi', isi)
  from monitoring_form.templat_pkwt where lokasi_id = p_lokasi_id and bagian = p_bagian $$;

create function public.mf_simpan_templat(p_lokasi_id integer, p_bagian text, p_nama_file text, p_isi text) returns void
language sql security invoker set search_path = '' as $$
  insert into monitoring_form.templat_pkwt (lokasi_id, bagian, nama_file, isi)
  values (p_lokasi_id, p_bagian, p_nama_file, p_isi)
  on conflict (lokasi_id, bagian) do update set nama_file = excluded.nama_file, isi = excluded.isi, diubah = now() $$;

create function public.mf_hapus_templat(p_lokasi_id integer, p_bagian text) returns void
language sql security invoker set search_path = '' as $$
  delete from monitoring_form.templat_pkwt where lokasi_id = p_lokasi_id and bagian = p_bagian $$;

revoke execute on function public.mf_daftar_templat(), public.mf_ambil_templat(integer, text),
  public.mf_simpan_templat(integer, text, text, text), public.mf_hapus_templat(integer, text) from public, anon;
grant execute on function public.mf_daftar_templat(), public.mf_ambil_templat(integer, text),
  public.mf_simpan_templat(integer, text, text, text), public.mf_hapus_templat(integer, text) to authenticated;
