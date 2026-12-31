-- Panel Admin Internal Tim INTERNSYNC (ADR 0019 / docs/21 Step 1A):
-- 3 fungsi agregasi Zero-PII ber-SECURITY DEFINER yang dikunci ketat hanya untuk `service_role`.
-- Menghindari batas 1.000 baris PostgREST dan memastikan tidak ada baris/kolom PII
-- (profiles, practice_turns, user_id, email, source_text, notes) yang keluar dari Postgres.

-- 1. Ikhtisar KPI, Corong Aktivitas, Distribusi Kelayakan, & Adopsi Portofolio
create or replace function public.admin_overview_metrics()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with ext as (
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
  from ext, post, opp, fb, app_funnel, prac, elig, pf;
$$;

-- 2. Telemetri AI (Biaya LLM harian tanpa tanggal bolong, Latensi Ekstraksi, Peta Koreksi, Latihan)
create or replace function public.admin_ai_telemetry(p_days int default 14)
returns jsonb
language sql
security definer
set search_path = public
as $$
  with params as (
    select greatest(1, least(coalesce(p_days, 14), 90))::int as days
  ),
  day_series as (
    select generate_series(
      (now() at time zone 'utc')::date - ((select days from params) - 1),
      (now() at time zone 'utc')::date,
      interval '1 day'
    )::date as day_utc
  ),
  daily_raw as (
    select
      (created_at at time zone 'utc')::date as day_utc,
      coalesce(sum(cost_usd), 0)::float8 as cost_usd,
      coalesce(sum(input_tokens), 0)::bigint as input_tokens,
      coalesce(sum(output_tokens), 0)::bigint as output_tokens,
      count(*)::int as requests
    from public.llm_usage
    where created_at >= (
      ((now() at time zone 'utc')::date - ((select days from params) - 1))::timestamp at time zone 'utc'
    )
    group by 1
  ),
  daily_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'date', to_char(ds.day_utc, 'YYYY-MM-DD'),
        'cost_usd', coalesce(dr.cost_usd, 0),
        'input_tokens', coalesce(dr.input_tokens, 0),
        'output_tokens', coalesce(dr.output_tokens, 0),
        'requests', coalesce(dr.requests, 0)
      )
      order by ds.day_utc asc
    ), '[]'::jsonb) as rows
    from day_series ds
    left join daily_raw dr on dr.day_utc = ds.day_utc
  ),
  by_kind_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'kind', k.kind,
        'requests', k.requests,
        'input_tokens', k.input_tokens,
        'output_tokens', k.output_tokens,
        'cost_usd', k.cost_usd
      )
      order by k.cost_usd desc, k.requests desc
    ), '[]'::jsonb) as rows
    from (
      select
        kind,
        count(*)::int as requests,
        coalesce(sum(input_tokens), 0)::bigint as input_tokens,
        coalesce(sum(output_tokens), 0)::bigint as output_tokens,
        coalesce(sum(cost_usd), 0)::float8 as cost_usd
      from public.llm_usage
      where created_at >= (
        ((now() at time zone 'utc')::date - ((select days from params) - 1))::timestamp at time zone 'utc'
      )
      group by kind
    ) k
  ),
  by_model_json as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'model', m.model,
        'requests', m.requests,
        'cost_usd', m.cost_usd
      )
      order by m.requests desc, m.cost_usd desc
    ), '[]'::jsonb) as rows
    from (
      select
        model,
        count(*)::int as requests,
        coalesce(sum(cost_usd), 0)::float8 as cost_usd
      from public.llm_usage
      where created_at >= (
        ((now() at time zone 'utc')::date - ((select days from params) - 1))::timestamp at time zone 'utc'
      )
      group by model
    ) m
  ),
  ext_perf as (
    select
      count(*)::int as total_count,
      coalesce(round(avg(latency_ms))::int, 0) as avg_latency_ms,
      coalesce(round(percentile_cont(0.95) within group (order by latency_ms))::int, 0) as p95_latency_ms,
      count(*) filter (where status = 'failed')::int as failed_count,
      count(*) filter (where source_type = 'text')::int as src_text,
      count(*) filter (where source_type = 'url')::int as src_url,
      count(*) filter (where source_type = 'image')::int as src_image,
      count(*) filter (where status = 'confirmed')::int as st_confirmed,
      count(*) filter (where status = 'needs_review')::int as st_needs_review,
      count(*) filter (where status = 'failed')::int as st_failed
    from public.extractions
  ),
  ext_errors as (
    select coalesce(jsonb_agg(
      jsonb_build_object('error_code', e.error_code, 'count', e.cnt)
      order by e.cnt desc, e.error_code asc
    ), '[]'::jsonb) as rows
    from (
      select error_code, count(*)::int as cnt
      from public.extractions
      where error_code is not null and error_code <> ''
      group by error_code
      order by cnt desc
      limit 8
    ) e
  ),
  corr_total as (
    select count(*)::int as total from public.extraction_corrections
  ),
  corr_fields as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'field', c.field,
        'count', c.cnt,
        'pct', case when (select total from corr_total) > 0
          then round((c.cnt::numeric / (select total from corr_total)) * 100, 1)::float8
          else 0 end
      )
      order by c.cnt desc, c.field asc
    ), '[]'::jsonb) as rows
    from (
      select field, count(*)::int as cnt
      from public.extraction_corrections
      group by field
      order by cnt desc
      limit 17
    ) c
  ),
  prac_stats as (
    select
      count(*)::int as total_sessions,
      count(*) filter (where ended_at is not null)::int as completed_sessions,
      coalesce(round(avg(extract(epoch from (ended_at - started_at)) / 60.0)
        filter (where ended_at is not null and ended_at > started_at and extract(epoch from (ended_at - started_at)) <= 10800)::numeric, 1)::float8, 0) as avg_duration_min,
      count(*) filter (where scenario = 'wawancara')::int as sc_wawancara,
      count(*) filter (where scenario = 'presentasi')::int as sc_presentasi,
      count(*) filter (where scenario = 'sidang')::int as sc_sidang,
      count(*) filter (where style = 'ramah')::int as st_ramah,
      count(*) filter (where style = 'standar')::int as st_standar,
      count(*) filter (where style = 'tegas')::int as st_tegas
    from public.practice_sessions
  )
  select jsonb_build_object(
    'days', (select days from params),
    'daily_usage', (select rows from daily_json),
    'usage_by_kind', (select rows from by_kind_json),
    'usage_by_model', (select rows from by_model_json),
    'extraction_perf', jsonb_build_object(
      'total_count', ep.total_count,
      'avg_latency_ms', ep.avg_latency_ms,
      'p95_latency_ms', ep.p95_latency_ms,
      'failure_rate_pct', case when ep.total_count > 0
        then round((ep.failed_count::numeric / ep.total_count) * 100, 1)::float8
        else 0 end,
      'by_source_type', jsonb_build_object(
        'text', ep.src_text,
        'url', ep.src_url,
        'image', ep.src_image
      ),
      'by_status', jsonb_build_object(
        'confirmed', ep.st_confirmed,
        'needs_review', ep.st_needs_review,
        'failed', ep.st_failed
      ),
      'top_errors', (select rows from ext_errors)
    ),
    'field_corrections_total', (select total from corr_total),
    'field_corrections', (select rows from corr_fields),
    'practice_stats', jsonb_build_object(
      'total_sessions', ps.total_sessions,
      'completed_sessions', ps.completed_sessions,
      'avg_duration_min', ps.avg_duration_min,
      'by_scenario', jsonb_build_object(
        'wawancara', ps.sc_wawancara,
        'presentasi', ps.sc_presentasi,
        'sidang', ps.sc_sidang
      ),
      'by_style', jsonb_build_object(
        'ramah', ps.st_ramah,
        'standar', ps.st_standar,
        'tegas', ps.st_tegas
      )
    )
  )
  from ext_perf ep, prac_stats ps;
$$;

-- 3. Ringkasan Operasi: Antrean Pengingat Email & Cache Pencarian (0 PII)
create or replace function public.admin_operations_summary()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with rem as (
    select
      count(*) filter (where sent_at is null and error is null)::int as scheduled,
      count(*) filter (where sent_at is not null)::int as sent,
      count(*) filter (where sent_at is null and error is not null)::int as failed,
      count(*) filter (where kind = 'd7')::int as d7,
      count(*) filter (where kind = 'd3')::int as d3,
      count(*) filter (where kind = 'd1')::int as d1
    from public.reminders
  ),
  rem_err as (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'kind', r.kind,
        'send_on', to_char(r.send_on, 'YYYY-MM-DD'),
        'error', left(r.error, 160)
      )
      order by r.send_on desc
    ), '[]'::jsonb) as rows
    from (
      select kind, send_on, error
      from public.reminders
      where error is not null and error <> ''
      order by send_on desc
      limit 10
    ) r
  ),
  cache as (
    select
      count(*)::int as total_entries,
      count(*) filter (where expires_at > now())::int as active_entries,
      count(*) filter (where expires_at <= now())::int as expired_entries
    from public.opportunity_search_cache
  )
  select jsonb_build_object(
    'reminders', jsonb_build_object(
      'scheduled', rem.scheduled,
      'sent', rem.sent,
      'failed', rem.failed,
      'by_kind', jsonb_build_object(
        'd7', rem.d7,
        'd3', rem.d3,
        'd1', rem.d1
      ),
      'recent_errors', (select rows from rem_err)
    ),
    'search_cache', jsonb_build_object(
      'total_entries', cache.total_entries,
      'active_entries', cache.active_entries,
      'expired_entries', cache.expired_entries
    )
  )
  from rem, cache;
$$;

revoke all on function public.admin_overview_metrics() from public, anon, authenticated;
grant execute on function public.admin_overview_metrics() to service_role;

revoke all on function public.admin_ai_telemetry(int) from public, anon, authenticated;
grant execute on function public.admin_ai_telemetry(int) to service_role;

revoke all on function public.admin_operations_summary() from public, anon, authenticated;
grant execute on function public.admin_operations_summary() to service_role;
