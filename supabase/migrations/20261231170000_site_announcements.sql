-- Global scheduled non-PII site announcements managed by internal INTERNSYNC team (docs/23 Step 4)
-- Public & authenticated users can ONLY read active in-window rows via RLS.
-- Writes are strictly service_role only (FastAPI /v1/admin/announcements).

create table if not exists public.site_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 120),
  body text not null check (char_length(trim(body)) between 5 and 320),
  tone text not null default 'info' check (tone in ('info', 'warn')),
  cta_label text check (cta_label is null or char_length(trim(cta_label)) between 2 and 40),
  cta_href text check (
    cta_href is null
    or (cta_href ~ '^/[^/]' or cta_href = '/' or cta_href ~ '^https?://')
  ),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_announcements_window_valid check (ends_at is null or ends_at > starts_at)
);

create index if not exists idx_site_announcements_active_window
  on public.site_announcements (is_active, starts_at desc);

create or replace function public.site_announcements_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_site_announcements_updated_at on public.site_announcements;
create trigger trg_site_announcements_updated_at
  before update on public.site_announcements
  for each row execute function public.site_announcements_touch_updated_at();

alter table public.site_announcements enable row level security;

drop policy if exists site_announcements_public_read_active on public.site_announcements;
create policy site_announcements_public_read_active
  on public.site_announcements
  for select
  to anon, authenticated
  using (
    is_active = true
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  );

revoke insert, update, delete on table public.site_announcements from anon, authenticated;
grant select on table public.site_announcements to anon, authenticated;
grant all on table public.site_announcements to service_role;
