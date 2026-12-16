-- PIC dipindah dari lokasi ke bagian kerja: satu lokasi bisa punya beberapa PIC.
alter table monitoring_form.bagian_lokasi
  add column pic text references monitoring_form.pic(nama) on update cascade on delete set null;
update monitoring_form.bagian_lokasi b set pic = l.pic from monitoring_form.lokasi l where l.id = b.lokasi_id and l.pic is not null;
alter table monitoring_form.lokasi drop column pic;

drop function public.mf_atur_pic(text, integer[]);
-- p_ids = id bagian_lokasi; p_pic kosong berarti PIC dikosongkan.
create function public.mf_atur_pic(p_pic text, p_ids integer[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  update monitoring_form.bagian_lokasi set pic = nullif(p_pic, '') where id = any (p_ids);
end $$;
revoke execute on function public.mf_atur_pic(text, integer[]) from public, anon;
grant execute on function public.mf_atur_pic(text, integer[]) to authenticated;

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
        select jsonb_agg(jsonb_build_object('id', b.id, 'kategori', b.kategori, 'bagian', b.bagian, 'jumlah', b.jumlah_anggota, 'pic', b.pic) order by b.id)
        from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id), '[]'::jsonb)
    ) order by l.nama)
    from monitoring_form.lokasi l), '[]'::jsonb);
end $$;

-- Mengubah lokasi menghapus dan membuat ulang bagian; PIC dibawa menurut nama bagian.
create or replace function public.mf_simpan_lokasi(p_id integer, p_nama text, p_bagian jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_id integer := p_id; v_nama text := btrim(p_nama); v_pic jsonb := '{}'::jsonb;
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  if coalesce(v_nama, '') = '' then raise exception 'Nama lokasi belum diisi.'; end if;
  if coalesce(jsonb_array_length(p_bagian), 0) = 0 then raise exception 'Minimal satu bagian kerja.'; end if;
  if exists (select 1 from monitoring_form.lokasi where lower(nama) = lower(v_nama) and id is distinct from p_id) then
    raise exception 'Nama lokasi itu sudah ada.';
  end if;
  if v_id is null then
    insert into monitoring_form.lokasi (nama) values (v_nama) returning id into v_id;
  else
    update monitoring_form.lokasi set nama = v_nama where id = v_id;
    if not found then raise exception 'Lokasi tidak ditemukan.'; end if;
    select coalesce(jsonb_object_agg(bagian, pic), '{}'::jsonb) into v_pic
      from monitoring_form.bagian_lokasi where lokasi_id = v_id and pic is not null;
    delete from monitoring_form.bagian_lokasi where lokasi_id = v_id;
  end if;
  insert into monitoring_form.bagian_lokasi (lokasi_id, kategori, bagian, jumlah_anggota, pic)
  select v_id, e->>'kategori', btrim(e->>'bagian'), (e->>'jumlah')::integer, v_pic->>btrim(e->>'bagian')
  from jsonb_array_elements(p_bagian) e;
  return v_id;
end $$;
