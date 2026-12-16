-- Rekap jumlah isian per lokasi dan bagian (tanpa isian uji) untuk halaman Rekap PIC, dan nomor WhatsApp PIC.
create function public.mf_isian_ringkas() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then raise exception 'Akun ini bukan admin.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('lokasi_id', lokasi_id, 'bagian', bagian, 'n', n))
    from (select lokasi_id, bagian, count(*) n from monitoring_form.isian where not uji group by 1, 2) x), '[]'::jsonb);
end $$;

alter table monitoring_form.pic add column hp text constraint cek_hp_pic check (hp ~ '^62\d{8,13}$');

create function public.mf_pic_hp() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not monitoring_form.is_admin() then raise exception 'Akun ini bukan admin.' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(nama, hp) from monitoring_form.pic where hp is not null), '{}'::jsonb);
end $$;

-- Nomor 08xx otomatis menjadi 628xx; kosong berarti menghapus nomor.
create function public.mf_atur_hp_pic(p_nama text, p_hp text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(coalesce(p_hp, ''), '[^0-9]', '', 'g');
begin
  if not monitoring_form.is_admin() then raise exception 'Akun ini bukan admin.' using errcode = '42501'; end if;
  if v like '0%' then v := '62' || substr(v, 2); end if;
  if v <> '' and v !~ '^62\d{8,13}$' then raise exception 'Nomor WhatsApp tidak valid.'; end if;
  update monitoring_form.pic set hp = nullif(v, '') where nama = p_nama;
end $$;

revoke execute on function public.mf_isian_ringkas(), public.mf_pic_hp(), public.mf_atur_hp_pic(text, text) from public, anon;
grant execute on function public.mf_isian_ringkas(), public.mf_pic_hp(), public.mf_atur_hp_pic(text, text) to authenticated;
