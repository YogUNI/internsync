-- RPC untuk menghitung total biaya LLM hari ini (UTC) secara akurat lintas-worker
-- dan tanpa terpotong batas 1.000 baris PostgREST (docs/15 P0-04).
create or replace function public.llm_spent_today_usd()
returns numeric
language sql
security definer
set search_path = public
as $$
  select coalesce(sum(cost_usd), 0)::numeric
  from public.llm_usage
  where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function public.llm_spent_today_usd() from public, anon, authenticated;
grant execute on function public.llm_spent_today_usd() to service_role;
