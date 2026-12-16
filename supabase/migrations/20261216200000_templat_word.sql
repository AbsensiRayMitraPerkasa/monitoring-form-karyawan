-- File templat PKWT (.docx) per jenis, dipakai semua lokasi. Hanya admin; isinya tidak disimpan di repo.
create table monitoring_form.templat_word (
  jenis text primary key check (jenis in ('ANGGOTA','CHIEF','DANRU','CS','PENGEMUDI','ADMIN','PRODUKSI')),
  nama_file text not null check (length(nama_file) <= 200),
  isi text not null check (length(isi) < 4000000),
  diubah timestamptz not null default now()
);
alter table monitoring_form.templat_word enable row level security;
revoke all on monitoring_form.templat_word from anon, authenticated;
grant select, insert, update on monitoring_form.templat_word to authenticated;
create policy admin_semua on monitoring_form.templat_word for all to authenticated
  using ((select monitoring_form.is_admin())) with check ((select monitoring_form.is_admin()));

create function public.mf_word_daftar() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(jenis, nama_file), '{}'::jsonb) from monitoring_form.templat_word $$;
create function public.mf_word_ambil(p_jenis text) returns text
language sql stable security invoker set search_path = '' as $$
  select isi from monitoring_form.templat_word where jenis = p_jenis $$;
create function public.mf_word_simpan(p_jenis text, p_nama text, p_isi text) returns void
language sql security invoker set search_path = '' as $$
  insert into monitoring_form.templat_word (jenis, nama_file, isi) values (p_jenis, p_nama, p_isi)
  on conflict (jenis) do update set nama_file = excluded.nama_file, isi = excluded.isi, diubah = now() $$;
revoke execute on function public.mf_word_daftar(), public.mf_word_ambil(text), public.mf_word_simpan(text, text, text) from public, anon;
grant execute on function public.mf_word_daftar(), public.mf_word_ambil(text), public.mf_word_simpan(text, text, text) to authenticated;
