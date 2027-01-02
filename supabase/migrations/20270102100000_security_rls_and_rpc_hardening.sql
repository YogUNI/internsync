-- Hardening Keamanan RLS, RPC & Batas Penyimpanan DB (docs/25 Step 1A):
--   H-03: Cabut `anon SELECT` langsung di `public.portfolios`; gantikan dengan RPC
--         `get_published_portfolio_by_slug(p_slug)` yang menyaring IPK/email/user_id di level SQL.
--   H-04: Kunci fungsi `SECURITY DEFINER` `sync_reminders(uuid)` agar tidak bisa dipanggil
--         oleh `anon` maupun `authenticated`.
--   M-05: Tambah DB `CHECK` constraint skema & ukuran pada `public.portfolios`.
--   L-02: Kunci `search_path` pada `site_announcements_touch_updated_at()` dan
--         eksplisitkan `to authenticated` pada policy `applications_own` & `tasks_own`.
--   L-04: Tambah RPC `admin_list_team_accounts()` khusus `service_role` (bebas batas 3.000 user).

-- ===== 1. H-03: Kunci `public.portfolios` dari `anon` & sediakan RPC publik tersanitasi =====
drop policy if exists portfolios_public_published_select on public.portfolios;
revoke select on public.portfolios from anon;

create or replace function public.get_published_portfolio_by_slug(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'slug', p.slug,
    'template_id', p.template_id,
    'accent_theme', p.accent_theme,
    'is_published', p.is_published,
    'display_name', p.display_name,
    'headline', p.headline,
    'bio', p.bio,
    'location', p.location,
    'availability_label', p.availability_label,
    'avatar_data_url', p.avatar_data_url,
    'education', (
      coalesce(p.education, '{}'::jsonb)
      - case
          when coalesce((p.privacy_flags->>'show_gpa')::boolean, false) then ''
          else 'gpa'
        end
      - case
          when coalesce((p.privacy_flags->>'show_university')::boolean, true) then ''
          else 'university_name'
        end
      - case
          when coalesce((p.privacy_flags->>'show_semester')::boolean, true) then ''
          else 'semester'
        end
    ),
    'skills', p.skills,
    'experiences', p.experiences,
    'projects', p.projects,
    'public_contacts', (
      coalesce(p.public_contacts, '{}'::jsonb)
      - case
          when coalesce((p.privacy_flags->>'show_email')::boolean, false) then ''
          else 'email'
        end
    ),
    'privacy_flags', p.privacy_flags,
    'layout_config', p.layout_config,
    'custom_blocks', p.custom_blocks
  )
  from public.portfolios p
  where p.slug = lower(trim(coalesce(p_slug, '')))
    and p.is_published = true
  limit 1;
$$;

revoke all on function public.get_published_portfolio_by_slug(text) from public;
grant execute on function public.get_published_portfolio_by_slug(text) to anon, authenticated, service_role;

-- ===== 2. H-04: Kunci fungsi `SECURITY DEFINER` pengingat =====
revoke all on function public.sync_reminders(uuid) from public, anon, authenticated;
grant execute on function public.sync_reminders(uuid) to service_role;

revoke all on function public.reminders_consent_granted(uuid) from public, anon;
grant execute on function public.reminders_consent_granted(uuid) to authenticated, service_role;

revoke all on function public.trg_sync_reminders_application() from public, anon, authenticated;
revoke all on function public.trg_sync_reminders_user() from public, anon, authenticated;

-- ===== 3. M-05: Batas skema & ukuran kolom media/JSONB pada `public.portfolios` =====
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_avatar_data_url_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_avatar_data_url_check
      check (
        avatar_data_url is null
        or (
          char_length(avatar_data_url) <= 160000
          and avatar_data_url ~* '^data:image/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$'
        )
      ) not valid;
    alter table public.portfolios validate constraint portfolios_avatar_data_url_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_projects_size_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_projects_size_check
      check (pg_column_size(projects) <= 2100000) not valid;
    alter table public.portfolios validate constraint portfolios_projects_size_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_custom_blocks_size_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_custom_blocks_size_check
      check (pg_column_size(custom_blocks) <= 2100000) not valid;
    alter table public.portfolios validate constraint portfolios_custom_blocks_size_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_experiences_size_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_experiences_size_check
      check (pg_column_size(experiences) <= 500000) not valid;
    alter table public.portfolios validate constraint portfolios_experiences_size_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_public_contacts_size_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_public_contacts_size_check
      check (pg_column_size(public_contacts) <= 50000) not valid;
    alter table public.portfolios validate constraint portfolios_public_contacts_size_check;
  end if;
end $$;

-- ===== 4. L-02: Kunci `search_path` fungsi trigger & scope RLS `to authenticated` =====
alter function public.site_announcements_touch_updated_at() set search_path = public;

drop policy if exists applications_own on public.applications;
create policy applications_own on public.applications
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists tasks_own on public.tasks;
create policy tasks_own on public.tasks
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ===== 5. L-04: RPC daftar akun admin internal (bebas batas paginasi 3.000 akun) =====
create or replace function public.admin_list_team_accounts()
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', u.id::text,
      'email', coalesce(u.email, ''),
      'created_at', u.created_at,
      'last_sign_in_at', u.last_sign_in_at
    )
    order by lower(coalesce(u.email, '')) asc
  ), '[]'::jsonb)
  from auth.users u
  where u.deleted_at is null
    and lower(trim(coalesce(u.raw_app_meta_data->>'role', ''))) = 'admin';
$$;

revoke all on function public.admin_list_team_accounts() from public, anon, authenticated;
grant execute on function public.admin_list_team_accounts() to service_role;
