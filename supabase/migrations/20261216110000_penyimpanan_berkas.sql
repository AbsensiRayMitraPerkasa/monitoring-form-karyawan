-- Penyimpanan berkas karyawan (foto KTP/KK/pas foto, CV, surat lamaran, ijazah). Bucket privat.
-- Jalur berkas: <id akun karyawan>/<jenis>.<jpg|png|pdf>  (admin tanpa akun: isian-<id>/<jenis>.<ext>)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumen-karyawan', 'dokumen-karyawan', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf'];

-- Karyawan boleh mengunggah ke folder akunnya sendiri, hanya setelah isiannya terkirim (tidak boleh menimpa).
create function public.mf_boleh_unggah() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from monitoring_form.isian where akun = (select auth.uid())) $$;
revoke execute on function public.mf_boleh_unggah() from public, anon;
grant execute on function public.mf_boleh_unggah() to authenticated;

create policy "karyawan unggah berkas sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'dokumen-karyawan' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.mf_boleh_unggah()));
create policy "admin kelola berkas" on storage.objects for all to authenticated
  using (bucket_id = 'dokumen-karyawan' and (select monitoring_form.is_admin()))
  with check (bucket_id = 'dokumen-karyawan' and (select monitoring_form.is_admin()));
