-- Nomor surat PKWT otomatis: NNN/RAYMP/PKWT/<kode lokasi>/421/<bulan romawi>/<tahun>.
-- Satu urutan untuk semua lokasi, kembali ke 001 tiap tahun; cetak ulang (tanggal mulai sama) memakai nomor lama.
create table monitoring_form.pkwt_nomor (
  id bigint generated always as identity primary key,
  tahun int not null, urut int not null,
  isian_id bigint references monitoring_form.isian(id) on delete set null, -- nomor tetap tercatat walau isian dihapus
  lokasi_id int not null, mulai date not null, surat date not null, nomor text not null,
  dibuat timestamptz not null default now(),
  unique (tahun, urut), unique (isian_id, mulai));
alter table monitoring_form.pkwt_nomor enable row level security;

create function public.mf_pkwt_nomor_berikut(p_tahun int) returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then raise exception 'Akun ini bukan admin.' using errcode = '42501'; end if;
  return (select coalesce(max(urut), 0) + 1 from monitoring_form.pkwt_nomor where tahun = p_tahun);
end $$;

-- p_daftar: [{"id": <isian>, "kode": "<kode lokasi>"}]; hasil: {"<isian>": "001/RAYMP/PKWT/KODE/421/XII/2026"}
create function public.mf_pkwt_nomor(p_lokasi_id int, p_daftar jsonb, p_surat date, p_mulai date, p_awal int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; r monitoring_form.pkwt_nomor; v_urut int; v_nomor text; hasil jsonb := '{}';
  romawi constant text[] := array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
begin
  if not monitoring_form.is_admin() then raise exception 'Akun ini bukan admin.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('pkwt_nomor')); -- dua admin tidak mendapat nomor yang sama
  for x in select (d.e->>'id')::bigint as id, d.e->>'kode' as kode
             from jsonb_array_elements(p_daftar) with ordinality d(e, n) order by d.n loop
    if not exists (select 1 from monitoring_form.isian where id = x.id and lokasi_id = p_lokasi_id) then
      raise exception 'Karyawan tidak ditemukan. Muat ulang halaman.';
    end if;
    if coalesce(x.kode, '') = '' then raise exception 'Kode nomor surat kosong.'; end if;
    select * into r from monitoring_form.pkwt_nomor where isian_id = x.id and mulai = p_mulai;
    if found then
      v_urut := r.urut;
    else
      select greatest(coalesce(max(urut), 0) + 1, coalesce(p_awal, 1)) into v_urut
        from monitoring_form.pkwt_nomor where tahun = extract(year from p_surat);
      r.surat := p_surat; r.tahun := extract(year from p_surat); r.id := null;
    end if;
    v_nomor := case when v_urut < 1000 then lpad(v_urut::text, 3, '0') else v_urut::text end
      || '/RAYMP/PKWT/' || x.kode || '/421/' || romawi[extract(month from r.surat)::int] || '/' || r.tahun;
    if r.id is null then
      insert into monitoring_form.pkwt_nomor (tahun, urut, isian_id, lokasi_id, mulai, surat, nomor)
      values (r.tahun, v_urut, x.id, p_lokasi_id, p_mulai, p_surat, v_nomor);
    else
      update monitoring_form.pkwt_nomor set nomor = v_nomor where id = r.id;
    end if;
    hasil := hasil || jsonb_build_object(x.id::text, v_nomor);
  end loop;
  return hasil;
end $$;
revoke execute on function public.mf_pkwt_nomor_berikut(int), public.mf_pkwt_nomor(int, jsonb, date, date, int) from public, anon;
grant execute on function public.mf_pkwt_nomor_berikut(int), public.mf_pkwt_nomor(int, jsonb, date, date, int) to authenticated;
