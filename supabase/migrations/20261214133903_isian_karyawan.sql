-- Isian form karyawan. Karyawan hanya bisa mengirim; membaca dan mengubah khusus admin.
create table monitoring_form.isian (
  id bigint generated always as identity primary key,
  lokasi_id integer not null references monitoring_form.lokasi(id),
  bagian text not null constraint cek_bagian_kerja check (bagian in (
    'KEAMANAN (SECURITY)', 'KEBERSIHAN (CLEANING SERVICE)', 'PENGEMUDI (DRIVER)',
    'PRAMUBAKTI /ADMINISTRASI / PTSP / FO', 'PENGAWAS (LEADER)', 'PRODUKSI', 'TEKNISI', 'SALES', 'TENAGA LAPANGAN')),
  divisi text,
  kontrak text constraint cek_masa_kontrak check (kontrak in ('Harian Lepas', 'Bulanan', 'Borong / Mingguan')),
  nama text not null constraint cek_nama check (nama ~ '^[A-Za-z][A-Za-z .,''\-]{2,}$' and length(nama) <= 120),
  kelamin text not null constraint cek_jenis_kelamin check (kelamin in ('Laki-laki', 'Perempuan')),
  nikah text not null constraint cek_status_pernikahan check (nikah in ('Belum menikah', 'Menikah', 'Cerai hidup', 'Cerai mati')),
  agama text not null constraint cek_agama check (agama in ('Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu')),
  alamat text not null constraint cek_alamat check (length(alamat) <= 500),
  hp text not null constraint cek_nomor_hp check (hp ~ '^(0|62)\d{8,13}$'),
  email text not null constraint cek_email check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 160),
  nik text not null unique constraint cek_nik check (nik ~ '^\d{16}$'),
  kk text not null constraint cek_nomor_kk check (kk ~ '^\d{16}$'),
  ibu text not null constraint cek_nama_ibu check (length(ibu) <= 120),
  bank text constraint cek_nama_bank check (length(bank) <= 60),
  rekening text constraint cek_nomor_rekening check (rekening ~ '^\d{6,20}$'),
  pemilik text constraint cek_pemilik_rekening check (length(pemilik) <= 120),
  baju text not null constraint cek_ukuran_baju check (baju in ('S', 'M', 'L', 'XL', 'XXL', 'L4', 'L5', 'L6', 'L7')),
  celana text not null constraint cek_ukuran_celana check (celana in ('30', '32', '34', '36', '38', '40', '42', '44')),
  sepatu text not null constraint cek_ukuran_sepatu check (sepatu ~ '^(3[6-9]|4[0-7])$'),
  dibuat timestamptz not null default now(),
  diubah timestamptz,
  constraint cek_kontrak_produksi check ((bagian = 'PRODUKSI') = (kontrak is not null))
);
create index isian_lokasi on monitoring_form.isian (lokasi_id);
alter table monitoring_form.isian enable row level security;
revoke all on monitoring_form.isian from anon, authenticated;
grant select, update, delete on monitoring_form.isian to authenticated;
create policy admin_semua on monitoring_form.isian for all to authenticated
  using ((select monitoring_form.is_admin())) with check ((select monitoring_form.is_admin()));

-- Merapikan isian sebelum disimpan; dipakai saat karyawan mengirim dan saat admin mengedit.
create function monitoring_form.rapikan(p_data jsonb, p_divisi text[]) returns monitoring_form.isian
language plpgsql immutable set search_path = '' as $$
declare v monitoring_form.isian; v_bersih jsonb;
begin
  select coalesce(jsonb_object_agg(key, nullif(btrim(value), '')), '{}'::jsonb) into v_bersih
  from jsonb_each_text(p_data);
  v := jsonb_populate_record(null::monitoring_form.isian, v_bersih);
  if v.bagian is distinct from 'PRODUKSI' then
    v.kontrak := null;
    v.divisi := null;
  elsif p_divisi is null then
    v.divisi := null;
  elsif v.divisi is null or not v.divisi = any (p_divisi) then
    raise exception 'Pilih divisi produksi.';
  end if;
  if num_nonnulls(v.bank, v.rekening, v.pemilik) not in (0, 3) then
    raise exception 'Data rekening harus diisi lengkap atau dikosongkan semua.';
  end if;
  return v;
end $$;

create function monitoring_form.pesan_salah(p_nama text) returns text
language sql immutable set search_path = '' as
$$ select 'Isian belum benar: ' || replace(regexp_replace(coalesce(p_nama, 'data'), '^cek_', ''), '_', ' ') || '.' $$;

create function public.mf_kirim_isian(p_kode text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare l monitoring_form.lokasi; v monitoring_form.isian; v_salah text;
begin
  select * into l from monitoring_form.lokasi where kode = p_kode and aktif;
  if not found then raise exception 'Link form ini tidak berlaku.'; end if;
  v := monitoring_form.rapikan(p_data, l.divisi);
  insert into monitoring_form.isian (lokasi_id, bagian, divisi, kontrak, nama, kelamin, nikah, agama, alamat,
    hp, email, nik, kk, ibu, bank, rekening, pemilik, baju, celana, sepatu)
  values (l.id, v.bagian, v.divisi, v.kontrak, v.nama, v.kelamin, v.nikah, v.agama, v.alamat,
    v.hp, v.email, v.nik, v.kk, v.ibu, v.bank, v.rekening, v.pemilik, v.baju, v.celana, v.sepatu);
exception
  when unique_violation then
    raise exception 'NIK ini sudah pernah mengisi form. Hubungi admin bila ada yang salah.';
  when check_violation then
    get stacked diagnostics v_salah = constraint_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
  when not_null_violation then
    get stacked diagnostics v_salah = column_name;
    raise exception '%', monitoring_form.pesan_salah(v_salah);
end $$;

create function public.mf_daftar_isian(p_lokasi_id integer) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'nama', l.nama, 'divisi', l.divisi,
      'anggota', (select coalesce(sum(b.jumlah_anggota), 0) from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id),
      'isian', coalesce((select jsonb_agg(to_jsonb(i) order by i.nama, i.id)
        from monitoring_form.isian i where i.lokasi_id = l.id), '[]'::jsonb))
    from monitoring_form.lokasi l where l.id = p_lokasi_id);
end $$;

create function public.mf_simpan_isian(p_id bigint, p_data jsonb) returns void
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

create function public.mf_hapus_isian(p_id bigint) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  delete from monitoring_form.isian where id = p_id;
end $$;

-- Daftar lokasi kini menyertakan jumlah yang sudah mengisi.
create or replace function public.mf_daftar_lokasi() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'nama', l.nama, 'aktif', l.aktif, 'kode', l.kode,
      'terisi', (select count(*) from monitoring_form.isian i where i.lokasi_id = l.id),
      'bagian', coalesce((
        select jsonb_agg(jsonb_build_object('kategori', b.kategori, 'bagian', b.bagian, 'jumlah', b.jumlah_anggota) order by b.id)
        from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id), '[]'::jsonb)
    ) order by l.nama)
    from monitoring_form.lokasi l), '[]'::jsonb);
end $$;

-- Lokasi yang sudah punya isian tidak boleh terhapus.
create or replace function public.mf_hapus_lokasi(p_id integer) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  if exists (select 1 from monitoring_form.isian where lokasi_id = p_id) then
    raise exception 'Lokasi ini sudah punya isian karyawan. Nonaktifkan saja, atau hapus dulu isiannya.';
  end if;
  delete from monitoring_form.bagian_lokasi where lokasi_id = p_id;
  delete from monitoring_form.lokasi where id = p_id;
end $$;

revoke execute on function public.mf_kirim_isian(text, jsonb), public.mf_daftar_isian(integer),
  public.mf_simpan_isian(bigint, jsonb), public.mf_hapus_isian(bigint),
  monitoring_form.rapikan(jsonb, text[]), monitoring_form.pesan_salah(text) from public, anon;
grant execute on function public.mf_daftar_isian(integer), public.mf_simpan_isian(bigint, jsonb),
  public.mf_hapus_isian(bigint), monitoring_form.rapikan(jsonb, text[]), monitoring_form.pesan_salah(text) to authenticated;
grant execute on function public.mf_kirim_isian(text, jsonb) to anon, authenticated;
