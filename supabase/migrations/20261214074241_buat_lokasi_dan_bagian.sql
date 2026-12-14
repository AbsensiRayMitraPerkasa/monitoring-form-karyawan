-- Struktur saja. Data lokasi sudah ada di Supabase dan sengaja tidak disimpan di repo.
create schema monitoring_form;

create table monitoring_form.lokasi (
  id integer primary key,
  nama text not null unique
);

create table monitoring_form.bagian_lokasi (
  id integer primary key,
  lokasi_id integer not null references monitoring_form.lokasi(id),
  kategori text not null,
  bagian text not null,
  jumlah_anggota integer not null check (jumlah_anggota > 0),
  unique (lokasi_id, bagian)
);

alter table monitoring_form.lokasi enable row level security;
alter table monitoring_form.bagian_lokasi enable row level security;
