-- Panel Admin Pertumbuhan, Laporan Bulanan & Monitor Live Presence (docs/24, ADR 0019):
-- 1. Tabel ephemeral `public.active_presence` (0 PII: tanpa user_id, email, IP, atau slug).
-- 2. RPC `upsert_active_presence`, `delete_active_presence`, `admin_live_presence_summary`.
-- 3. RPC `admin_growth_metrics(p_months int)` (agregasi murni non-admin, 0 PII).
-- 4. Pengayaan `admin_overview_metrics()` (backward-compatible + ringkasan pengguna & live presence).
-- Seluruh fungsi dikunci ketat dengan `SECURITY DEFINER` hanya untuk `service_role`.

-- ===== 1. Tabel Ephemeral Live Presence (0 PII) =====
create table if not exists public.active_presence (
  session_key text primary key check (char_length(session_key) between 8 and 64),
  actor_fingerprint text check (
    actor_fingerprint is null or char_length(actor_fingerprint) between 8 and 64
  ),
  is_authenticated boolean not null default false,
  route_group text not null default '/' check (char_length(route_group) between 1 and 40),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_active_presence_last_seen
  on public.active_presence (last_seen_at desc);

alter table public.active_presence enable row level security;

revoke all on public.active_presence from public, anon, authenticated;

-- ===== 2. RPC Tulis & Hapus Presence (service_role only) =====
create or replace function public.upsert_active_presence(
  p_session_key text,
  p_actor_fingerprint text,
  p_is_authenticated boolean,
  p_route_group text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.active_presence (
    session_key,
    actor_fingerprint,
    is_authenticated,
    route_group,
    last_seen_at
  )
  values (
    left(trim(p_session_key), 64),
    case
      when p_actor_fingerprint is null or trim(p_actor_fingerprint) = '' then null
      else left(trim(p_actor_fingerprint), 64)
    end,
    coalesce(p_is_authenticated, false),
    coalesce(nullif(left(trim(p_route_group), 40), ''), '/'),
    now()
  )
  on conflict (session_key) do update
  set
    actor_fingerprint = excluded.actor_fingerprint,
    is_authenticated = excluded.is_authenticated,
    route_group = excluded.route_group,
    last_seen_at = now();

  -- Bersihkan sesi basi (> 5 menit) agar tabel selalu super ringan
  delete from public.active_presence
  where last_seen_at < now() - interval '5 minutes';
end;
$$;

create or replace function public.delete_active_presence(p_session_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.active_presence
  where session_key = left(trim(p_session_key), 64);
end;
$$;

-- ===== 3. RPC Ringkasan Live Presence (jendela aktif 90 detik) =====
create or replace function public.admin_live_presence_summary()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with active_rows as (
    select
      session_key,
      actor_fingerprint,
      is_authenticated,
      route_group
    from public.active_presence
    where last_seen_at >= now() - interval '90 seconds'
  ),
  counts as (
    select
      count(distinct actor_fingerprint) filter (
        where is_authenticated = true and actor_fingerprint is not null
      )::int as online_logged_in,
      count(*) filter (where is_authenticated = false)::int as online_guests,
      count(*)::int as active_tabs
    from active_rows
  ),
  pages as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'route_group', p.route_group,
        'count', p.cnt
      )
      order by p.cnt desc, p.route_group asc
    ), '[]'::jsonb) as rows
    from (
      select
        route_group,
        count(distinct coalesce(actor_fingerprint, session_key))::int as cnt
      from active_rows
      group by route_group
      order by cnt desc, route_group asc
      limit 8
    ) p
  )
  select jsonb_build_object(
    'online_total', (c.online_logged_in + c.online_guests)::int,
    'online_logged_in', c.online_logged_in,
    'online_guests', c.online_guests,
    'active_tabs', c.active_tabs,
    'window_seconds', 90,
    'active_pages', (select rows from pages),
    'measured_at', now()
  )
  from counts c;
$$;

-- ===== 4. RPC Pertumbuhan Pengguna, Rapor Bulanan & Demografi Agregat (0 PII) =====
create or replace function public.admin_growth_metrics(p_months int default 6)
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  with params as (
    select
      greatest(3, least(coalesce(p_months, 6), 12))::int as months,
      date_trunc('month', now() at time zone 'Asia/Jakarta')::date as cur_month_wib
  ),
  month_series as (
    select generate_series(
      (select cur_month_wib from params) - make_interval(months => ((select months from params) - 1)),
      (select cur_month_wib from params),
      interval '1 month'
    )::date as month_start
  ),
  -- Murni akun mahasiswa (mengecualikan role admin & akun terhapus)
  student_users as (
    select
      u.id,
      u.created_at,
      u.last_sign_in_at
    from auth.users u
    where u.deleted_at is null
      and coalesce(u.raw_app_meta_data->>'role', '') <> 'admin'
  ),
  student_profiles as (
    select
      p.user_id,
      p.program_name,
      p.semester,
      p.gpa,
      p.skills,
      p.interests
    from public.profiles p
    join student_users su on su.id = p.user_id
  ),
  activity_events as (
    select su.id as user_id, su.last_sign_in_at as ev_at
    from student_users su
    where su.last_sign_in_at is not null

    union all
    select e.user_id, e.created_at as ev_at
    from public.extractions e
    join student_users su on su.id = e.user_id

    union all
    select er.user_id, er.created_at as ev_at
    from public.eligibility_runs er
    join student_users su on su.id = er.user_id

    union all
    select a.user_id, a.updated_at as ev_at
    from public.applications a
    join student_users su on su.id = a.user_id

    union all
    select ps.user_id, ps.started_at as ev_at
    from public.practice_sessions ps
    join student_users su on su.id = ps.user_id

    union all
    select pf.user_id, pf.updated_at as ev_at
    from public.portfolios pf
    join student_users su on su.id = pf.user_id
  ),
  user_counts as (
    select
      count(*)::int as total_users,
      count(*) filter (
        where date_trunc('month', created_at at time zone 'Asia/Jakarta')::date
          = (select cur_month_wib from params)
      )::int as new_users_this_month,
      count(*) filter (
        where date_trunc('month', created_at at time zone 'Asia/Jakarta')::date
          = ((select cur_month_wib from params) - interval '1 month')::date
      )::int as new_users_prev_month,
      count(*) filter (where created_at >= now() - interval '7 days')::int as new_users_7d,
      count(*) filter (where created_at >= now() - interval '30 days')::int as new_users_30d
    from student_users
  ),
  active_kpis as (
    select
      count(distinct user_id) filter (where ev_at >= now() - interval '24 hours')::int as dau,
      count(distinct user_id) filter (where ev_at >= now() - interval '7 days')::int as wau,
      count(distinct user_id) filter (where ev_at >= now() - interval '30 days')::int as mau
    from activity_events
  ),
  returning_30d as (
    select count(*)::int as cnt
    from (
      select user_id
      from activity_events
      where ev_at >= now() - interval '30 days'
      group by user_id
      having count(distinct (ev_at at time zone 'Asia/Jakarta')::date) >= 2
    ) r
  ),
  onboarding as (
    select
      count(*) filter (
        where nullif(trim(coalesce(program_name, '')), '') is not null
          and semester is not null
          and gpa is not null
      )::int as completed,
      count(*) filter (
        where nullif(trim(coalesce(program_name, '')), '') is not null
      )::int as with_program
    from student_profiles
  ),
  -- Agregasi bulanan (WIB / Asia/Jakarta)
  m_new_users as (
    select
      date_trunc('month', created_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from student_users
    group by 1
  ),
  m_active_users as (
    select
      date_trunc('month', ev_at at time zone 'Asia/Jakarta')::date as m,
      count(distinct user_id)::int as cnt
    from activity_events
    group by 1
  ),
  m_extractions as (
    select
      date_trunc('month', created_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from public.extractions
    group by 1
  ),
  m_eligibility as (
    select
      date_trunc('month', created_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from public.eligibility_runs
    group by 1
  ),
  m_applied as (
    select
      date_trunc('month', updated_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from public.applications
    where status in ('applied', 'interview', 'result')
    group by 1
  ),
  m_practice as (
    select
      date_trunc('month', started_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from public.practice_sessions
    group by 1
  ),
  m_portfolios as (
    select
      date_trunc('month', updated_at at time zone 'Asia/Jakarta')::date as m,
      count(*)::int as cnt
    from public.portfolios
    where is_published = true
    group by 1
  ),
  m_llm_cost as (
    select
      date_trunc('month', created_at at time zone 'Asia/Jakarta')::date as m,
      coalesce(sum(cost_usd), 0)::float8 as cost_usd
    from public.llm_usage
    group by 1
  ),
  monthly_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'month', to_char(ms.month_start, 'YYYY-MM'),
        'new_users', coalesce(mnu.cnt, 0),
        'cumulative_users', (
          select count(*)::int
          from student_users su2
          where date_trunc('month', su2.created_at at time zone 'Asia/Jakarta')::date <= ms.month_start
        ),
        'active_users', coalesce(mau.cnt, 0),
        'extractions', coalesce(me.cnt, 0),
        'eligibility_runs', coalesce(mel.cnt, 0),
        'applications_applied', coalesce(ma.cnt, 0),
        'practice_sessions', coalesce(mp.cnt, 0),
        'portfolios_published', coalesce(mpf.cnt, 0),
        'llm_cost_usd', coalesce(ml.cost_usd, 0)
      )
      order by ms.month_start asc
    ), '[]'::jsonb) as rows
    from month_series ms
    left join m_new_users mnu on mnu.m = ms.month_start
    left join m_active_users mau on mau.m = ms.month_start
    left join m_extractions me on me.m = ms.month_start
    left join m_eligibility mel on mel.m = ms.month_start
    left join m_applied ma on ma.m = ms.month_start
    left join m_practice mp on mp.m = ms.month_start
    left join m_portfolios mpf on mpf.m = ms.month_start
    left join m_llm_cost ml on ml.m = ms.month_start
  ),
  app_pipeline as (
    select
      count(*)::int as total,
      count(*) filter (where a.status = 'saved')::int as saved,
      count(*) filter (where a.status = 'preparing')::int as preparing,
      count(*) filter (where a.status = 'ready')::int as ready,
      count(*) filter (where a.status = 'applied')::int as applied,
      count(*) filter (where a.status = 'interview')::int as interview,
      count(*) filter (where a.status = 'result')::int as result,
      count(*) filter (where a.status = 'withdrawn')::int as withdrawn
    from public.applications a
    join student_users su on su.id = a.user_id
  ),
  top_programs_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'program', tp.label,
        'count', tp.cnt,
        'pct', case
          when (select with_program from onboarding) > 0
            then round((tp.cnt::numeric / (select with_program from onboarding)) * 100, 1)::float8
          else 0
        end
      )
      order by tp.cnt desc, tp.label asc
    ), '[]'::jsonb) as rows
    from (
      select
        min(trim(program_name)) as label,
        count(*)::int as cnt
      from student_profiles
      where nullif(trim(coalesce(program_name, '')), '') is not null
      group by lower(trim(program_name))
      order by cnt desc, min(trim(program_name)) asc
      limit 8
    ) tp
  ),
  semester_json as (
    select jsonb_build_array(
      jsonb_build_object(
        'bucket', 'Semester 1-2',
        'count', count(*) filter (where semester between 1 and 2)::int
      ),
      jsonb_build_object(
        'bucket', 'Semester 3-4',
        'count', count(*) filter (where semester between 3 and 4)::int
      ),
      jsonb_build_object(
        'bucket', 'Semester 5-6',
        'count', count(*) filter (where semester between 5 and 6)::int
      ),
      jsonb_build_object(
        'bucket', 'Semester 7-8',
        'count', count(*) filter (where semester between 7 and 8)::int
      ),
      jsonb_build_object(
        'bucket', 'Semester 9+',
        'count', count(*) filter (where semester >= 9)::int
      ),
      jsonb_build_object(
        'bucket', 'Belum diisi',
        'count', greatest(
          0,
          (select total_users from user_counts)
          - count(*) filter (where semester is not null)::int
        )::int
      )
    ) as rows
    from student_profiles
  ),
  top_skills_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object('skill', ts.label, 'count', ts.cnt)
      order by ts.cnt desc, ts.label asc
    ), '[]'::jsonb) as rows
    from (
      select
        min(trim(sk)) as label,
        count(distinct user_id)::int as cnt
      from (
        select sp.user_id, unnest(sp.skills) as sk
        from student_profiles sp
      ) raw_sk
      where nullif(trim(coalesce(sk, '')), '') is not null
      group by lower(trim(sk))
      order by cnt desc, min(trim(sk)) asc
      limit 10
    ) ts
  ),
  interest_counts_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object('interest', ic.label, 'count', ic.cnt)
      order by ic.cnt desc, ic.label asc
    ), '[]'::jsonb) as rows
    from (
      select
        lower(trim(intr)) as label,
        count(distinct user_id)::int as cnt
      from (
        select sp.user_id, unnest(sp.interests) as intr
        from student_profiles sp
      ) raw_in
      where nullif(trim(coalesce(intr, '')), '') is not null
      group by lower(trim(intr))
      order by cnt desc, lower(trim(intr)) asc
      limit 40
    ) ic
  ),
  active_opp_by_domain_json as (
    select coalesce(jsonb_object_agg(d.domain, d.cnt), '{}'::jsonb) as mapping
    from (
      select
        domain,
        count(*)::int as cnt
      from public.opportunity_feed
      where is_active = true
        and (deadline is null or deadline >= current_date)
        and (expires_at is null or expires_at > now())
      group by domain
    ) d
  )
  select jsonb_build_object(
    'months', (select months from params),
    'kpis', jsonb_build_object(
      'total_users', uc.total_users,
      'new_users_this_month', uc.new_users_this_month,
      'new_users_prev_month', uc.new_users_prev_month,
      'mom_growth_pct', case
        when uc.new_users_prev_month > 0
          then round(((uc.new_users_this_month - uc.new_users_prev_month)::numeric / uc.new_users_prev_month) * 100, 1)::float8
        else null
      end,
      'new_users_7d', uc.new_users_7d,
      'new_users_30d', uc.new_users_30d,
      'dau', ak.dau,
      'wau', ak.wau,
      'mau', ak.mau,
      'returning_users_30d', r30.cnt,
      'onboarding_completed', ob.completed,
      'onboarding_rate_pct', case
        when uc.total_users > 0
          then round((ob.completed::numeric / uc.total_users) * 100, 1)::float8
        else 0
      end
    ),
    'monthly_series', (select rows from monthly_json),
    'application_pipeline', jsonb_build_object(
      'total', ap.total,
      'saved', ap.saved,
      'preparing', ap.preparing,
      'ready', ap.ready,
      'applied', ap.applied,
      'interview', ap.interview,
      'result', ap.result,
      'withdrawn', ap.withdrawn
    ),
    'demographics', jsonb_build_object(
      'profiles_with_program', ob.with_program,
      'top_programs', (select rows from top_programs_json),
      'semester_buckets', (select rows from semester_json),
      'top_skills', (select rows from top_skills_json),
      'interest_counts', (select rows from interest_counts_json),
      'active_opportunities_by_domain', (select mapping from active_opp_by_domain_json)
    ),
    'live_presence', public.admin_live_presence_summary()
  )
  from user_counts uc, active_kpis ak, returning_30d r30, onboarding ob, app_pipeline ap;
$$;

-- ===== 5. Pengayaan `admin_overview_metrics()` (100% backward-compatible) =====
create or replace function public.admin_overview_metrics()
returns jsonb
language sql
security definer
set search_path = public, auth
as $$
  with student_users as (
    select id, created_at, last_sign_in_at
    from auth.users
    where deleted_at is null
      and coalesce(raw_app_meta_data->>'role', '') <> 'admin'
  ),
  usr as (
    select
      count(*)::int as total_users,
      count(*) filter (
        where date_trunc('month', created_at at time zone 'Asia/Jakarta')::date
          = date_trunc('month', now() at time zone 'Asia/Jakarta')::date
      )::int as new_users_this_month
    from student_users
  ),
  usr_mau as (
    select count(distinct user_id)::int as mau_30d
    from (
      select id as user_id from student_users where last_sign_in_at >= now() - interval '30 days'
      union
      select e.user_id from public.extractions e join student_users su on su.id = e.user_id where e.created_at >= now() - interval '30 days'
      union
      select er.user_id from public.eligibility_runs er join student_users su on su.id = er.user_id where er.created_at >= now() - interval '30 days'
      union
      select a.user_id from public.applications a join student_users su on su.id = a.user_id where a.updated_at >= now() - interval '30 days'
      union
      select ps.user_id from public.practice_sessions ps join student_users su on su.id = ps.user_id where ps.started_at >= now() - interval '30 days'
      union
      select pf.user_id from public.portfolios pf join student_users su on su.id = pf.user_id where pf.updated_at >= now() - interval '30 days'
    ) act
  ),
  usr_onb as (
    select
      count(*) filter (
        where nullif(trim(coalesce(p.program_name, '')), '') is not null
          and p.semester is not null
          and p.gpa is not null
      )::int as completed
    from public.profiles p
    join student_users su on su.id = p.user_id
  ),
  ext as (
    select
      count(*)::int as total,
      count(*) filter (where created_at >= now() - interval '7 days')::int as last_7d,
      count(*) filter (where status = 'confirmed')::int as confirmed
    from public.extractions
  ),
  post as (
    select count(*)::int as total from public.postings
  ),
  opp as (
    select
      count(*) filter (where is_active = true and (deadline is null or deadline >= current_date))::int as active_valid,
      count(*) filter (where is_active = true and deadline < current_date)::int as expired_active,
      count(*) filter (where is_active = false)::int as archived
    from public.opportunity_feed
  ),
  fb as (
    select
      count(*)::int as total,
      count(*) filter (where helpful = true)::int as helpful
    from public.feedback
  ),
  app_funnel as (
    select
      count(*) filter (where status in ('applied', 'interview', 'result'))::int as applied_or_beyond
    from public.applications
  ),
  prac as (
    select count(*)::int as total from public.practice_sessions
  ),
  elig as (
    select
      count(*)::int as total,
      count(*) filter (where coalesce(result->>'overall', '') = 'layak')::int as memenuhi,
      count(*) filter (where coalesce(result->>'overall', '') in ('perlu_verifikasi', 'perlu_dicek', 'perlu_upaya'))::int as perlu_dicek,
      count(*) filter (where coalesce(result->>'overall', '') = 'belum_layak')::int as belum_memenuhi
    from public.eligibility_runs
  ),
  pf as (
    select
      count(*)::int as total,
      count(*) filter (where is_published = true)::int as published,
      count(*) filter (where is_published = false)::int as draft,
      count(*) filter (where template_id = 'editorial-atelier')::int as t_editorial,
      count(*) filter (where template_id = 'studio-grid')::int as t_studio,
      count(*) filter (where template_id = 'midnight-craft')::int as t_midnight
    from public.portfolios
  )
  select jsonb_build_object(
    'total_users', usr.total_users,
    'new_users_this_month', usr.new_users_this_month,
    'mau_30d', usr_mau.mau_30d,
    'onboarding_rate_pct', case
      when usr.total_users > 0
        then round((usr_onb.completed::numeric / usr.total_users) * 100, 1)::float8
      else 0
    end,
    'live_presence', public.admin_live_presence_summary(),
    'extractions_total', ext.total,
    'extractions_7d', ext.last_7d,
    'extractions_confirmed', ext.confirmed,
    'postings_total', post.total,
    'opportunities_active', opp.active_valid,
    'opportunities_expired', opp.expired_active,
    'opportunities_archived', opp.archived,
    'llm_spent_today_usd', coalesce(public.llm_spent_today_usd(), 0)::float8,
    'feedback_total', fb.total,
    'feedback_helpful', fb.helpful,
    'funnel_applied', app_funnel.applied_or_beyond,
    'funnel_practice', prac.total,
    'eligibility_distribution', jsonb_build_object(
      'memenuhi', elig.memenuhi,
      'perlu_dicek', elig.perlu_dicek,
      'belum_memenuhi', elig.belum_memenuhi,
      'total', elig.total
    ),
    'portfolio_adoption', jsonb_build_object(
      'total', pf.total,
      'published', pf.published,
      'draft', pf.draft,
      'by_template', jsonb_build_object(
        'editorial-atelier', pf.t_editorial,
        'studio-grid', pf.t_studio,
        'midnight-craft', pf.t_midnight
      )
    )
  )
  from usr, usr_mau, usr_onb, ext, post, opp, fb, app_funnel, prac, elig, pf;
$$;

-- ===== 6. Kunci Izin Eksekusi Khusus `service_role` =====
revoke all on function public.upsert_active_presence(text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.upsert_active_presence(text, text, boolean, text) to service_role;

revoke all on function public.delete_active_presence(text) from public, anon, authenticated;
grant execute on function public.delete_active_presence(text) to service_role;

revoke all on function public.admin_live_presence_summary() from public, anon, authenticated;
grant execute on function public.admin_live_presence_summary() to service_role;

revoke all on function public.admin_growth_metrics(int) from public, anon, authenticated;
grant execute on function public.admin_growth_metrics(int) to service_role;

revoke all on function public.admin_overview_metrics() from public, anon, authenticated;
grant execute on function public.admin_overview_metrics() to service_role;
