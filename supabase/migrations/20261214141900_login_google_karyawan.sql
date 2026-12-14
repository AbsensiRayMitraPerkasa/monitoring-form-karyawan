-- Karyawan wajib masuk (Google) sebelum mengirim. Satu akun dan satu NIK hanya untuk satu isian.
alter table monitoring_form.isian
  add column akun uuid references auth.users(id) on delete set null,
  add column akun_email text,
  add column uji boolean not null default false;

-- Akun yang boleh mengisi berkali-kali (untuk uji coba). Emailnya diisi langsung di database, bukan di repo.
create table monitoring_form.pengecualian (email text primary key check (email = lower(email)));
alter table monitoring_form.pengecualian enable row level security;
revoke all on monitoring_form.pengecualian from anon, authenticated;

create function monitoring_form.dikecualikan() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from monitoring_form.pengecualian where email = lower((select auth.jwt()) ->> 'email')) $$;
revoke execute on function monitoring_form.dikecualikan() from public, anon, authenticated;

-- Batas satu akun dan satu NIK tidak berlaku untuk isian uji.
alter table monitoring_form.isian drop constraint isian_nik_key;
create unique index isian_nik on monitoring_form.isian (nik) where not uji;
create unique index isian_akun on monitoring_form.isian (akun) where not uji;

create function public.mf_sudah_isi() returns boolean
language sql stable security definer set search_path = '' as
$$ select not monitoring_form.dikecualikan()
   and exists (select 1 from monitoring_form.isian where akun = (select auth.uid())) $$;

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
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, kelamin, nikah, agama, alamat,
    hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu, akun, akun_email, uji)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.kelamin, v.nikah, v.agama, v.alamat,
    v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu,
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

revoke execute on function public.mf_sudah_isi(), public.mf_kirim_isian(text, jsonb) from public, anon;
grant execute on function public.mf_sudah_isi(), public.mf_kirim_isian(text, jsonb) to authenticated;

-- Isian uji tidak dihitung sebagai "sudah mengisi".
create or replace function public.mf_daftar_lokasi() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'nama', l.nama, 'aktif', l.aktif, 'kode', l.kode,
      'terisi', (select count(*) from monitoring_form.isian i where i.lokasi_id = l.id and not i.uji),
      'bagian', coalesce((
        select jsonb_agg(jsonb_build_object('kategori', b.kategori, 'bagian', b.bagian, 'jumlah', b.jumlah_anggota) order by b.id)
        from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id), '[]'::jsonb)
    ) order by l.nama)
    from monitoring_form.lokasi l), '[]'::jsonb);
end $$;
