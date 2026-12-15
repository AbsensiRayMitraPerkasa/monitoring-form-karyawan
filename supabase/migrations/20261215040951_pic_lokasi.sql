-- PIC per lokasi. Daftar nama diisi langsung di database (repo publik).
create table monitoring_form.pic (
  nama text primary key
);
alter table monitoring_form.pic enable row level security;
revoke all on monitoring_form.pic from anon, authenticated;
grant select on monitoring_form.pic to authenticated;
create policy admin_lihat on monitoring_form.pic for select to authenticated
  using ((select monitoring_form.is_admin()));

alter table monitoring_form.lokasi
  add column pic text references monitoring_form.pic(nama) on update cascade on delete set null;

create function public.mf_daftar_pic() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(nama order by nama) from monitoring_form.pic), '[]'::jsonb);
end $$;

-- p_pic kosong berarti PIC lokasi terpilih dikosongkan.
create function public.mf_atur_pic(p_pic text, p_ids integer[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  update monitoring_form.lokasi set pic = nullif(p_pic, '') where id = any (p_ids);
end $$;

create or replace function public.mf_daftar_lokasi() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then
    raise exception 'Akun ini bukan admin.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'nama', l.nama, 'aktif', l.aktif, 'kode', l.kode, 'pic', l.pic,
      'terisi', (select count(*) from monitoring_form.isian i where i.lokasi_id = l.id and not i.uji),
      'bagian', coalesce((
        select jsonb_agg(jsonb_build_object('kategori', b.kategori, 'bagian', b.bagian, 'jumlah', b.jumlah_anggota) order by b.id)
        from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id), '[]'::jsonb)
    ) order by l.nama)
    from monitoring_form.lokasi l), '[]'::jsonb);
end $$;

revoke execute on function public.mf_daftar_pic(), public.mf_atur_pic(text, integer[]) from public, anon;
grant execute on function public.mf_daftar_pic(), public.mf_atur_pic(text, integer[]) to authenticated;
