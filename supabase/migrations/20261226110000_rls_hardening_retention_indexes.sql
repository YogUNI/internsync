-- Audit Batch 2 (docs/15 P0-02, P1-08, P1-09, P1-10, P1-11, P2-07):
-- 1. Ketatkan RLS applications_own & tasks_own agar tidak bisa menautkan FK lintas-pengguna.
-- 2. Batasi UPDATE klien pada public.postings hanya ke kolom `archived`.
-- 3. Setel batas 5 MB dan whitelist MIME pada bucket Storage `posters`.
-- 4. Tambah fungsi `public.purge_expired_data()` untuk retensi otomatis.
-- 5. Kunci `set search_path = public` pada fungsi-fungsi Postgres & tambah indeks kueri panas.

-- 1. Cross-tenant FK guard on applications & tasks
drop policy if exists applications_own on public.applications;
create policy applications_own on public.applications
  for all
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.postings p
      where p.id = posting_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists tasks_own on public.tasks;
create policy tasks_own on public.tasks
  for all
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.applications a
      where a.id = application_id
        and a.user_id = (select auth.uid())
    )
  );

-- 2. Column-level UPDATE restriction on postings (authenticated may only toggle `archived`)
revoke update on public.postings from authenticated;
grant update (archived) on public.postings to authenticated;

-- 3. Storage bucket `posters` size (5 MB) & MIME whitelist
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'posters';

-- 4. Retention & auto-purge function:
--    - Deletes llm_usage & audit_logs older than 90 days directly in SQL.
--    - Returns expired poster paths (> 1 hour) so the API removes them via the
--      Supabase Storage API (Supabase blocks direct DELETE on storage.objects).
create or replace function public.purge_expired_data()
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_poster_paths text[] := array[]::text[];
  v_llm_usage integer := 0;
  v_audit_logs integer := 0;
begin
  select coalesce(array_agg(name), array[]::text[])
    into v_poster_paths
    from storage.objects
   where bucket_id = 'posters'
     and created_at < now() - interval '1 hour';

  delete from public.llm_usage
   where created_at < now() - interval '90 days';
  get diagnostics v_llm_usage = row_count;

  delete from public.audit_logs
   where created_at < now() - interval '90 days';
  get diagnostics v_audit_logs = row_count;

  return jsonb_build_object(
    'expired_poster_paths', to_jsonb(v_poster_paths),
    'llm_usage_deleted', v_llm_usage,
    'audit_logs_deleted', v_audit_logs
  );
end;
$$;

revoke all on function public.purge_expired_data() from public, anon, authenticated;
grant execute on function public.purge_expired_data() to service_role;

-- 5. Lock search_path on existing functions
alter function public.set_updated_at() set search_path = public;
alter function public.application_can_move(text, text) set search_path = public;
alter function public.enforce_application_status_transition() set search_path = public;
alter function public.reminders_consent_granted(uuid) set search_path = public;

-- 6. Prevent sync_reminders from scheduling rows for already-expired deadlines
create or replace function public.sync_reminders(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  app record;
begin
  select user_id, deadline, status
    into app
    from public.applications
   where id = p_application_id;
  if not found then
    return;
  end if;

  if app.deadline is null
     or app.deadline < (now() at time zone 'utc')::date
     or app.status not in ('saved', 'preparing', 'ready')
     or not public.reminders_consent_granted(app.user_id) then
    delete from public.reminders where application_id = p_application_id;
    return;
  end if;

  insert into public.reminders (user_id, application_id, kind, send_on)
  values
    (app.user_id, p_application_id, 'd7', app.deadline - 7),
    (app.user_id, p_application_id, 'd3', app.deadline - 3),
    (app.user_id, p_application_id, 'd1', app.deadline - 1)
  on conflict (application_id, kind) do update
    set user_id = excluded.user_id,
        send_on = excluded.send_on,
        sent_at = case
          when public.reminders.send_on is distinct from excluded.send_on then null
          else public.reminders.sent_at
        end,
        error = case
          when public.reminders.send_on is distinct from excluded.send_on then null
          else public.reminders.error
        end;
end;
$$;

-- 7. Hot-query indexes & drop obsolete global text_hash index
create index if not exists practice_sessions_user_started_idx
  on public.practice_sessions (user_id, started_at desc);
create index if not exists practice_turns_session_idx
  on public.practice_turns (session_id, turn_index);
create index if not exists practice_turns_user_idx
  on public.practice_turns (user_id);
create index if not exists extraction_corrections_user_idx
  on public.extraction_corrections (user_id);
create index if not exists extraction_corrections_extraction_idx
  on public.extraction_corrections (extraction_id);
create index if not exists reminders_user_idx
  on public.reminders (user_id);
drop index if exists public.extractions_text_hash_idx;
