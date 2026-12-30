-- Batch G3.4A (MAT-28E1 / ADR 0017 / docs/17):
-- Tambah kolom modular `layout_config` (jsonb) dan `custom_blocks` (jsonb) pada
-- `public.portfolios` untuk mendukung kustomisasi penuh section (Navbar, Hero,
-- Font, Sudut, Proyek, Pengalaman, Keterampilan, Footer, urutan section) dan
-- 5 jenis blok bebas (galeri foto, cerita berfoto, banner sorotan, kutipan,
-- serta sertifikat/prestasi).
--
-- 100% backward-compatible: baris lama otomatis terisi '{}' dan '[]' lalu
-- dipetakan ke setelan bawaan masing-masing template oleh resolver aplikasi.

alter table public.portfolios
  add column if not exists layout_config jsonb not null default '{}'::jsonb,
  add column if not exists custom_blocks jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'portfolios_layout_config_is_object'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_layout_config_is_object
      check (jsonb_typeof(layout_config) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'portfolios_custom_blocks_is_array'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_custom_blocks_is_array
      check (jsonb_typeof(custom_blocks) = 'array');
  end if;
end
$$;
