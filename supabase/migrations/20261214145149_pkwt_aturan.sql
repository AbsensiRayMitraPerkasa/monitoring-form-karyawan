-- Teks baku PKWT ('*' = umum, lainnya per bagian kerja) dan aturan per lokasi.
-- Isinya diisi langsung di database (hanya admin), tidak disimpan di repo.
create table monitoring_form.pkwt_baku (bagian text primary key, isi jsonb not null);
create table monitoring_form.pkwt_atur (
  lokasi_id integer not null references monitoring_form.lokasi(id) on delete cascade,
  bagian text not null,
  isi jsonb not null check (length(isi::text) < 100000),
  diubah timestamptz not null default now(),
  primary key (lokasi_id, bagian)
);
alter table monitoring_form.pkwt_baku enable row level security;
alter table monitoring_form.pkwt_atur enable row level security;
revoke all on monitoring_form.pkwt_baku, monitoring_form.pkwt_atur from anon, authenticated;
grant select on monitoring_form.pkwt_baku to authenticated;
grant select, insert, update on monitoring_form.pkwt_atur to authenticated;
create policy admin_semua on monitoring_form.pkwt_baku for all to authenticated
  using ((select monitoring_form.is_admin())) with check ((select monitoring_form.is_admin()));
create policy admin_semua on monitoring_form.pkwt_atur for all to authenticated
  using ((select monitoring_form.is_admin())) with check ((select monitoring_form.is_admin()));

create function public.mf_pkwt_daftar() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('lokasi_id', a.lokasi_id, 'lokasi', l.nama, 'bagian', a.bagian)
    order by l.nama, a.bagian), '[]'::jsonb)
  from monitoring_form.pkwt_atur a join monitoring_form.lokasi l on l.id = a.lokasi_id $$;

-- Gabungan teks umum, teks bagian, lalu aturan lokasi (yang belakangan menang).
create function public.mf_pkwt_ambil(p_lokasi_id integer, p_bagian text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce((select isi from monitoring_form.pkwt_baku where bagian = '*'), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_baku where bagian = p_bagian), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_atur where lokasi_id = p_lokasi_id and bagian = p_bagian), '{}'::jsonb) $$;

create function public.mf_pkwt_simpan(p_lokasi_id integer, p_bagian text, p_isi jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into monitoring_form.pkwt_atur (lokasi_id, bagian, isi) values (p_lokasi_id, p_bagian, p_isi)
  on conflict (lokasi_id, bagian) do update set isi = excluded.isi, diubah = now() $$;

revoke execute on function public.mf_pkwt_daftar(), public.mf_pkwt_ambil(integer, text),
  public.mf_pkwt_simpan(integer, text, jsonb) from public, anon;
grant execute on function public.mf_pkwt_daftar(), public.mf_pkwt_ambil(integer, text),
  public.mf_pkwt_simpan(integer, text, jsonb) to authenticated;
