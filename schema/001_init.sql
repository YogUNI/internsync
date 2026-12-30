-- INTERNSYNC: migrasi awal (Supabase / Postgres)
-- Letakkan di supabase/migrations/<timestamp>_init.sql
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ===== Profil dan persetujuan =====
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  university_name text,           -- teks bebas, tidak ada relasi ke tabel kampus
  program_name text,              -- teks bebas
  semester int check (semester between 1 and 14),
  gpa numeric(3,2) check (gpa between 0 and 4),
  interests text[] not null default '{}',
  skills text[] not null default '{}',
  documents_owned text[] not null default '{}',   -- centang: cv, portofolio, ...
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('reminders','store_posting_text','store_practice_transcript')),
  policy_version text not null,
  granted boolean not null,
  created_at timestamptz not null default now()
);
create index on public.consents (user_id, purpose, created_at desc);

-- ===== Ekstraksi, posting, kelayakan =====
create table public.extractions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,   -- tamu tidak menulis baris (ADR 0005)
  doc_kind text not null default 'lowongan' check (doc_kind in ('lowongan','panduan')),
  source_type text not null check (source_type in ('text','url','image')),
  source_ref text,                                  -- tautan, bila ada
  text_hash text not null,                          -- sha256 teks ternormalisasi (cache)
  status text not null check (status in ('queued','running','needs_review','confirmed','failed')),
  pipeline_version text not null,
  result jsonb,                                     -- JobRequirements atau Guide (lihat schema/)
  cost_usd numeric(10,6) not null default 0,
  latency_ms int,
  error_code text,
  created_at timestamptz not null default now()
);
create index on public.extractions (user_id, created_at desc);
create index on public.extractions (text_hash);
create index on public.extractions (user_id, text_hash);   -- cache per pengguna (ADR 0005)

create table public.extraction_corrections (
  id uuid primary key default gen_random_uuid(),
  extraction_id uuid not null references public.extractions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  field text not null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

create table public.postings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  extraction_id uuid references public.extractions(id) on delete set null,
  title text not null,
  company text,
  job_type text check (job_type in ('mandiri','wajib_kuliah','program_resmi','tidak_jelas')) default 'tidak_jelas',
  requirements jsonb not null,                      -- JobRequirements terkonfirmasi
  deadline date,
  source_text text,                                -- hanya bila pengguna menyetujui 'store_posting_text'
  confirmed_at timestamptz not null default now(),
  archived boolean not null default false
);
create index on public.postings (user_id, deadline);

create table public.eligibility_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  posting_id uuid not null references public.postings(id) on delete cascade,
  profile_snapshot jsonb not null,
  result jsonb not null,                            -- overall, criteria[], skill_score
  engine_version text not null,
  created_at timestamptz not null default now()
);
create index on public.eligibility_runs (posting_id, created_at desc);

-- ===== Papan, tugas, pengingat =====
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  posting_id uuid not null references public.postings(id) on delete cascade,
  status text not null default 'saved'
    check (status in ('saved','preparing','ready','applied','interview','result','withdrawn')),
  notes text,
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, posting_id)
);
create trigger trg_applications_updated before update on public.applications
  for each row execute function public.set_updated_at();

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  source text not null default 'template' check (source in ('template','gap','guide','user')),
  template_key text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.tasks (application_id, due_date);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  kind text not null check (kind in ('d7','d3','d1')),
  send_on date not null,
  sent_at timestamptz,
  error text,
  unique (application_id, kind)
);
create index on public.reminders (send_on) where sent_at is null;

-- ===== Ruang Latihan =====
create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  posting_id uuid references public.postings(id) on delete set null,
  scenario text not null check (scenario in ('wawancara','sidang','presentasi')),
  style text not null default 'standar' check (style in ('ramah','standar','tegas')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  summary jsonb                                    -- metrik dan saran; tanpa audio
);
create table public.practice_turns (                -- hanya bila consent 'store_practice_transcript'
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  turn_index int not null,
  role text not null check (role in ('interviewer','user')),
  text text not null,
  metrics jsonb,
  created_at timestamptz not null default now()
);

-- ===== Operasional =====
create table public.llm_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null,                               -- extract, guide, dialog, rubric, assistant
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10,6) not null default 0,
  created_at timestamptz not null default now()
);
create index on public.llm_usage (created_at);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('extraction','eligibility','practice','assistant')),
  target_id uuid not null,
  helpful boolean not null,
  note text,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null,
  meta jsonb not null default '{}',                 -- tanpa data pribadi
  created_at timestamptz not null default now()
);

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.extractions enable row level security;
alter table public.extraction_corrections enable row level security;
alter table public.postings enable row level security;
alter table public.eligibility_runs enable row level security;
alter table public.applications enable row level security;
alter table public.tasks enable row level security;
alter table public.reminders enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_turns enable row level security;
alter table public.llm_usage enable row level security;
alter table public.feedback enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_own on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy consents_select on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy consents_insert on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
create policy extractions_select on public.extractions for select to authenticated using (user_id = (select auth.uid()));
create policy corrections_select on public.extraction_corrections for select to authenticated using (user_id = (select auth.uid()));
create policy postings_select on public.postings for select to authenticated using (user_id = (select auth.uid()));
create policy postings_update on public.postings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy elig_select on public.eligibility_runs for select to authenticated using (user_id = (select auth.uid()));
create policy applications_own on public.applications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_own on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reminders_select on public.reminders for select to authenticated using (user_id = (select auth.uid()));
create policy practice_sessions_select on public.practice_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy practice_turns_select on public.practice_turns for select to authenticated using (user_id = (select auth.uid()));
create policy feedback_insert on public.feedback for insert to authenticated with check (user_id = (select auth.uid()));
create policy feedback_select on public.feedback for select to authenticated using (user_id = (select auth.uid()));
-- llm_usage dan audit_logs: tanpa policy (hanya service role)
-- insert ke extractions/postings/eligibility_runs/practice_*: hanya service role (API server)

-- ===== Storage: bucket poster pribadi =====
insert into storage.buckets (id, name, public) values ('posters','posters', false) on conflict do nothing;
create policy posters_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'posters' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy posters_select on storage.objects for select to authenticated
  using (bucket_id = 'posters' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy posters_delete on storage.objects for delete to authenticated
  using (bucket_id = 'posters' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===== 15. Katalog Eksplor Magang & Cache Pencarian Legal (ADR 0016 / G2.1) =====
create table public.opportunity_feed (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  company text not null,
  domain text not null check (
    domain in (
      'teknologi', 'data', 'desain', 'pemasaran', 'keuangan',
      'sdm', 'bisnis', 'hukum', 'teknik', 'lainnya'
    )
  ),
  location text not null default 'Indonesia',
  work_mode text not null default 'tidak_disebutkan' check (
    work_mode in ('remote', 'hybrid', 'onsite', 'tidak_disebutkan')
  ),
  program_type text not null default 'mandiri' check (
    program_type in ('mandiri', 'wajib_kuliah', 'program_resmi', 'tidak_jelas')
  ),
  min_semester smallint check (min_semester is null or min_semester between 1 and 14),
  min_gpa numeric(3,2) check (min_gpa is null or (min_gpa >= 0 and min_gpa <= 4)),
  duration_months numeric(4,1) check (duration_months is null or duration_months > 0),
  majors text[] not null default '{}',
  skills text[] not null default '{}',
  required_documents text[] not null default array['cv']::text[],
  deadline date,
  source_platform text not null,
  source_url text,
  source_type text not null check (
    source_type in ('curated', 'community_optin', 'google_cse')
  ),
  description text not null,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_opportunity_feed_active_domain
  on public.opportunity_feed (is_active, domain, deadline);
create index idx_opportunity_feed_source_type
  on public.opportunity_feed (source_type, is_active);
alter table public.opportunity_feed enable row level security;
create policy opportunity_feed_select_active on public.opportunity_feed
  for select to authenticated, anon
  using (is_active = true and (expires_at is null or expires_at > now()));

create table public.opportunity_search_cache (
  id uuid primary key default gen_random_uuid(),
  query_hash text not null unique,
  query_text text not null,
  provider text not null default 'google_cse',
  items jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index idx_opportunity_search_cache_expires
  on public.opportunity_search_cache (expires_at);
alter table public.opportunity_search_cache enable row level security;

-- ===== 16. Auto-Portfolio Builder (ADR 0017 / G3.1) =====
create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (
    slug ~ '^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$'
    and slug !~ '--'
    and slug not in (
      'admin','api','akun','beranda','bedah','hasil','kelayakan','latihan',
      'lowongan','masuk','mulai','p','papan','peta','portofolio','privasi',
      'profil','settings','support','tentang'
    )
  ),
  template_id text not null default 'editorial-atelier' check (
    template_id in ('editorial-atelier', 'studio-grid', 'midnight-craft')
  ),
  accent_theme text not null default 'default' check (
    accent_theme in (
      'default','terracotta','sage','crimson','cobalt','vermilion',
      'teal','champagne','sky','emerald'
    )
  ),
  is_published boolean not null default false,
  display_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  location text,
  availability_label text,
  avatar_data_url text,
  education jsonb not null default '{}'::jsonb,
  skills text[] not null default '{}',
  experiences jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  public_contacts jsonb not null default '{}'::jsonb,
  privacy_flags jsonb not null default '{"show_gpa":false,"show_email":false,"show_university":true,"show_semester":true}'::jsonb,
  layout_config jsonb not null default '{}'::jsonb check (jsonb_typeof(layout_config) = 'object'),
  custom_blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(custom_blocks) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_portfolios_published_slug
  on public.portfolios (slug)
  where is_published = true;
alter table public.portfolios enable row level security;
create policy portfolios_own on public.portfolios
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy portfolios_public_published_select on public.portfolios
  for select to anon, authenticated
  using (is_published = true);

-- ===== Penjadwalan (aktifkan ekstensi pg_cron dan pg_net di dashboard) =====
-- select cron.schedule('reminders-daily', '0 1 * * *',
--   $$ select net.http_post(url := 'https://API_HOST/internal/cron/reminders',
--      headers := jsonb_build_object('x-cron-secret', '<CRON_SHARED_SECRET>')) $$);
-- select cron.schedule('purge-posters', '*/30 * * * *',
--   $$ delete from storage.objects where bucket_id='posters' and created_at < now() - interval '1 hour' $$);
