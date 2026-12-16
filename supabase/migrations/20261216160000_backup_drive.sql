-- Backup berkas ke Google Drive: daftar berkas hanya untuk fungsi backup-berkas yang membawa kunci benar.
create table monitoring_form.kunci_backup (hash text primary key); -- sha256 kunci; kuncinya tidak disimpan
alter table monitoring_form.kunci_backup enable row level security;

create function public.mf_backup_daftar(p_kunci text, p_sejak timestamptz, p_jalur text)
returns table (jalur text, diubah timestamptz, lokasi text, nama text, nik text, jenis text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from monitoring_form.kunci_backup k
                  where k.hash = encode(sha256(convert_to(coalesce(p_kunci, ''), 'utf8')), 'hex')) then
    raise exception 'Kunci salah.' using errcode = '42501';
  end if;
  return query
    with berkas as ( -- hanya versi terbaru tiap jenis per karyawan
      select distinct on (regexp_replace(o.name, '/[^/]+$', ''), substring(o.name from '([a-z]+)(-[0-9]+)?\.[a-z]+$'))
             o.name, coalesce(o.updated_at, o.created_at) as waktu,
             regexp_replace(o.name, '/[^/]+$', '') as folder, substring(o.name from '([a-z]+)(-[0-9]+)?\.[a-z]+$') as jenis
      from storage.objects o where o.bucket_id = 'dokumen-karyawan'
      order by regexp_replace(o.name, '/[^/]+$', ''), substring(o.name from '([a-z]+)(-[0-9]+)?\.[a-z]+$'),
               coalesce(o.updated_at, o.created_at) desc)
    select b.name, b.waktu, l.nama, i.nama, i.nik, b.jenis
    from berkas b
    join monitoring_form.isian i on i.folder = b.folder and not i.uji
    join monitoring_form.lokasi l on l.id = i.lokasi_id
    where (b.waktu, b.name) > (p_sejak, p_jalur)
    order by b.waktu, b.name limit 25;
end $$;
revoke execute on function public.mf_backup_daftar(text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.mf_backup_daftar(text, timestamptz, text) to service_role;
