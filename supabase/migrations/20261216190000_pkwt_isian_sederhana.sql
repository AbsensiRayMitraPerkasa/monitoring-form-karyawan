-- Form PKWT sederhana: aturan boleh disimpan per bagian kerja dan sub bagian (kunci "BAGIAN|JABATAN").
-- Teks templat tetap diisi langsung di database, tidak disimpan di repo.

-- Gabungan teks umum, teks bagian, teks sub bagian, lalu aturan lokasi (yang belakangan menang).
create or replace function public.mf_pkwt_ambil(p_lokasi_id integer, p_bagian text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce((select isi from monitoring_form.pkwt_baku where bagian = '*'), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_baku where bagian = split_part(p_bagian, '|', 1)), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_baku where bagian = p_bagian and p_bagian like '%|%'), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_atur where lokasi_id = p_lokasi_id and bagian = split_part(p_bagian, '|', 1)), '{}'::jsonb)
    || coalesce((select isi from monitoring_form.pkwt_atur where lokasi_id = p_lokasi_id and bagian = p_bagian and p_bagian like '%|%'), '{}'::jsonb) $$;

-- Simpan menggabungkan dengan isi lama, sehingga form sederhana tidak menghapus teks pasal yang pernah diubah.
create or replace function public.mf_pkwt_simpan(p_lokasi_id integer, p_bagian text, p_isi jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into monitoring_form.pkwt_atur as a (lokasi_id, bagian, isi) values (p_lokasi_id, p_bagian, p_isi)
  on conflict (lokasi_id, bagian) do update set isi = a.isi || excluded.isi, diubah = now() $$;

create or replace function public.mf_pkwt_daftar() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('lokasi_id', a.lokasi_id, 'lokasi', l.nama, 'bagian', a.bagian,
    'siap', a.isi ? 'mulai') order by l.nama, a.bagian), '[]'::jsonb)
  from monitoring_form.pkwt_atur a join monitoring_form.lokasi l on l.id = a.lokasi_id $$;
