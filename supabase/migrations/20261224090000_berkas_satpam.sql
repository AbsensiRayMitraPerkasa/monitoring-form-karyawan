-- Berkas khusus satpam: KTA, surat keterangan sehat, sertifikat Gada Pratama/Madya/Utama.
create or replace function public.mf_boleh_unggah(p_jalur text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_jalur ~ '^[0-9a-f-]{36}/(ktp|fotokk|pasfoto|cv|lamaran|ijazah|kta|sehat|gadapratama|gadamadya|gadautama)(-[0-9]{13})?\.(jpg|png|pdf)$'
     and exists (select 1 from monitoring_form.isian
                  where folder = split_part(p_jalur, '/', 1) and coalesce(diubah, dibuat) > now() - interval '1 hour')
     and (select count(*) from storage.objects
           where bucket_id = 'dokumen-karyawan' and name like split_part(p_jalur, '/', 1) || '/%') < 40
$$;
