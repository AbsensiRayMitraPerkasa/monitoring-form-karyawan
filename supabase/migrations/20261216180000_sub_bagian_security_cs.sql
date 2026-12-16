-- Sub bagian: jabatan (security, cleaning service) dan penempatan (security anggota).
-- Boleh kosong di database (isian lama); kewajiban memilih diterapkan di form.
alter table monitoring_form.isian
  add column jabatan text constraint cek_jabatan check (jabatan in ('CHIEF','KOMANDAN REGU','WAKIL KOMANDAN REGU','ANGGOTA','KOORDINATOR')),
  add column penempatan text constraint cek_penempatan check (penempatan in ('SEKPRI','SEKWAN','PKD'));

-- Sub bagian yang tidak sesuai bagian kerjanya dibuang.
create function monitoring_form.rapikan_sub() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.bagian = 'KEAMANAN (SECURITY)' then
    if new.jabatan = 'KOORDINATOR' then new.jabatan := null; end if;
  elsif new.bagian = 'KEBERSIHAN (CLEANING SERVICE)' then
    if new.jabatan not in ('KOORDINATOR','ANGGOTA') then new.jabatan := null; end if;
  else
    new.jabatan := null;
  end if;
  if new.bagian <> 'KEAMANAN (SECURITY)' or new.jabatan is distinct from 'ANGGOTA' then new.penempatan := null; end if;
  return new;
end $$;
create trigger rapikan_sub before insert or update on monitoring_form.isian
  for each row execute function monitoring_form.rapikan_sub();

-- Ketiga fungsi simpan ikut menulis dua kolom baru.
do $$
declare f record; s text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('mf_kirim_isian','mf_ubah_isian_saya','mf_simpan_isian') loop
    s := pg_get_functiondef(f.oid);
    if f.proname = 'mf_kirim_isian' then
      s := replace(s, 'uji, token)', 'uji, token, jabatan, penempatan)');
      s := replace(s, 'monitoring_form.dikecualikan(), v.token)', 'monitoring_form.dikecualikan(), v.token, v.jabatan, v.penempatan)');
    else
      s := replace(s, 'sepatu = v.sepatu,', 'sepatu = v.sepatu, jabatan = v.jabatan, penempatan = v.penempatan,');
    end if;
    if s not like '%v.penempatan%' then raise exception 'fungsi % tidak berubah', f.proname; end if;
    execute s;
  end loop;
end $$;
