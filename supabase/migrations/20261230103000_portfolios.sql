-- Batch G3.1 (MAT-28A / ADR 0017):
-- Tabel portofolio mahasiswa `public.portfolios` untuk Auto-Portfolio Builder
-- (`/portofolio`, web publik `/p/[slug]`, serta ekspor PDF/PPTX).
-- Privasi ketat berbasis opt-in (UU PDP & Aturan Emas #3):
--   1. `is_published` bernilai `false` secara bawaan (Draft Privat).
--   2. `privacy_flags` menonaktifkan `show_gpa` dan `show_email` secara bawaan.
--   3. RLS mengizinkan `SELECT` publik (`anon`, `authenticated`) HANYA jika `is_published = true`.

create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (
    slug ~ '^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$'
    and slug !~ '--'
    and slug not in (
      'admin',
      'api',
      'akun',
      'beranda',
      'bedah',
      'hasil',
      'kelayakan',
      'latihan',
      'lowongan',
      'masuk',
      'mulai',
      'p',
      'papan',
      'peta',
      'portofolio',
      'privasi',
      'profil',
      'settings',
      'support',
      'tentang'
    )
  ),
  template_id text not null default 'editorial-atelier' check (
    template_id in ('editorial-atelier', 'studio-grid', 'midnight-craft')
  ),
  accent_theme text not null default 'default' check (
    accent_theme in (
      'default',
      'terracotta',
      'sage',
      'crimson',
      'cobalt',
      'vermilion',
      'teal',
      'champagne',
      'sky',
      'emerald'
    )
  ),
  is_published boolean not null default false,
  display_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  location text,
  availability_label text,
  education jsonb not null default '{}'::jsonb,
  skills text[] not null default '{}',
  experiences jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  public_contacts jsonb not null default '{}'::jsonb,
  privacy_flags jsonb not null default '{"show_gpa":false,"show_email":false,"show_university":true,"show_semester":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_portfolios_published_slug
  on public.portfolios (slug)
  where is_published = true;

drop trigger if exists portfolios_updated_at on public.portfolios;
create trigger portfolios_updated_at
  before update on public.portfolios
  for each row execute function public.set_updated_at();

alter table public.portfolios enable row level security;

drop policy if exists portfolios_own on public.portfolios;
create policy portfolios_own on public.portfolios
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists portfolios_public_published_select on public.portfolios;
create policy portfolios_public_published_select on public.portfolios
  for select
  to anon, authenticated
  using (is_published = true);
