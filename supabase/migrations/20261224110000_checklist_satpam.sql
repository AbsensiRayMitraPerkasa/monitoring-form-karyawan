-- Checklist kelengkapan satpam per lokasi (diatur di kotak Link Form) dan unggah susulan.
alter table monitoring_form.lokasi add column berkas_satpam text[] not null default '{}'
  constraint cek_berkas_satpam check (berkas_satpam <@ array['gadapratama','gadamadya','gadautama','lamaran','skck','sehat','kta','lain']);

create function public.mf_atur_berkas(p_id integer, p_berkas text[]) returns void
language plpgsql set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  update monitoring_form.lokasi set berkas_satpam = coalesce(p_berkas, '{}') where id = p_id;
  if not found then raise exception 'Lokasi tidak ditemukan.'; end if;
end $$;
revoke execute on function public.mf_atur_berkas(integer, text[]) from public, anon;
grant execute on function public.mf_atur_berkas(integer, text[]) to authenticated;

-- HP yang sudah mengisi membuka jendela unggah 1 jam tanpa mengubah datanya.
create function public.mf_buka_unggah(p_token uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_folder text;
begin
  update monitoring_form.isian set diubah = now() where token = p_token returning folder into v_folder;
  if v_folder is null then raise exception 'Data tidak ditemukan. Muat ulang halaman ini.'; end if;
  return v_folder;
end $$;
revoke execute on function public.mf_buka_unggah(uuid) from public;
grant execute on function public.mf_buka_unggah(uuid) to anon, authenticated;

create or replace function public.mf_boleh_unggah(p_jalur text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_jalur ~ '^[0-9a-f-]{36}/(ktp|fotokk|pasfoto|cv|lamaran|ijazah|kta|skck|sehat|gadapratama|gadamadya|gadautama|lainsatu|laindua|laintiga)(-[0-9]{13})?\.(jpg|png|pdf)$'
     and exists (select 1 from monitoring_form.isian
                  where folder = split_part(p_jalur, '/', 1) and coalesce(diubah, dibuat) > now() - interval '1 hour')
     and (select count(*) from storage.objects
           where bucket_id = 'dokumen-karyawan' and name like split_part(p_jalur, '/', 1) || '/%') < 40
$$;

-- mf_form, mf_isian_saya, dan mf_daftar_lokasi ikut membawa daftar yang diminta.
do $$
declare f record; s text; baru text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('mf_form','mf_isian_saya','mf_daftar_lokasi') loop
    s := pg_get_functiondef(f.oid);
    baru := case f.proname
      when 'mf_form' then replace(s, '''divisi'', divisi)', '''divisi'', divisi, ''diminta'', berkas_satpam)')
      when 'mf_isian_saya' then replace(s, '''folder'', i.folder,', '''folder'', i.folder, ''diminta'', l.berkas_satpam,')
      else replace(s, '''kode'', l.kode,', '''kode'', l.kode, ''berkas_satpam'', l.berkas_satpam,')
    end;
    if baru = s then raise exception 'fungsi % tidak berubah', f.proname; end if;
    execute baru;
  end loop;
end $$;
