-- Akses baca progres pengisian untuk bot pengingat. Tanpa data pribadi karyawan. Hash kunci diisi langsung di database.
create table monitoring_form.kunci_bot (hash text primary key);
alter table monitoring_form.kunci_bot enable row level security;
revoke all on monitoring_form.kunci_bot from anon, authenticated;

create function public.mf_bot_data(p_kunci text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from monitoring_form.kunci_bot where hash = encode(sha256(convert_to(p_kunci, 'UTF8')), 'hex')) then
    raise exception 'Kunci salah.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'lokasi', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'nama', l.nama, 'kode', l.kode,
        'terisi', (select count(*) from monitoring_form.isian i where i.lokasi_id = l.id and not i.uji),
        'bagian', coalesce((select jsonb_agg(jsonb_build_object('kategori', b.kategori, 'bagian', b.bagian, 'jumlah', b.jumlah_anggota, 'pic', b.pic) order by b.id)
          from monitoring_form.bagian_lokasi b where b.lokasi_id = l.id), '[]'::jsonb)) order by l.nama)
      from monitoring_form.lokasi l where l.aktif), '[]'::jsonb),
    'ringkas', coalesce((select jsonb_agg(jsonb_build_object('lokasi_id', lokasi_id, 'bagian', bagian, 'n', n))
      from (select lokasi_id, bagian, count(*) n from monitoring_form.isian where not uji group by 1, 2) x), '[]'::jsonb),
    'hp', coalesce((select jsonb_object_agg(nama, hp) from monitoring_form.pic where hp is not null), '{}'::jsonb));
end $$;
revoke execute on function public.mf_bot_data(text) from public, anon, authenticated;
grant execute on function public.mf_bot_data(text) to service_role;
