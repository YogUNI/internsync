-- Pengingat tenggat: baris `reminders` d7/d3/d1 sinkron dengan tenggat lamaran
-- selama consent `reminders` aktif dan lamaran belum dilamar (docs/10 5.6).
create or replace function public.reminders_consent_granted(p_user uuid)
returns boolean
language sql
stable
as $$
  select coalesce(
    (select granted from public.consents
      where user_id = p_user and purpose = 'reminders'
      order by created_at desc
      limit 1),
    false
  );
$$;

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

create or replace function public.trg_sync_reminders_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_reminders(new.id);
  return new;
end;
$$;

create or replace function public.trg_sync_reminders_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  app_id uuid;
begin
  for app_id in
    select id from public.applications where user_id = new.user_id
  loop
    perform public.sync_reminders(app_id);
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_applications_sync_reminders on public.applications;
create trigger trg_applications_sync_reminders
  after insert or update of deadline, status on public.applications
  for each row execute function public.trg_sync_reminders_application();

drop trigger if exists trg_consents_sync_reminders on public.consents;
create trigger trg_consents_sync_reminders
  after insert on public.consents
  for each row
  when (new.purpose = 'reminders')
  execute function public.trg_sync_reminders_user();

revoke all on function public.reminders_consent_granted(uuid) from public;
revoke all on function public.sync_reminders(uuid) from public;
grant execute on function public.reminders_consent_granted(uuid) to authenticated, service_role;
grant execute on function public.sync_reminders(uuid) to service_role;