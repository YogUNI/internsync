-- Papan lamaran: transisi status hanya maju satu langkah; `withdrawn` boleh dari
-- status mana pun sebelum `result` dan bersifat final (docs/01, docs/04 §5, docs/13 D10).
create or replace function public.application_can_move(from_status text, to_status text)
returns boolean
language sql
immutable
as $$
  select case
    when from_status = to_status then false
    when from_status in ('result', 'withdrawn') then false
    when to_status = 'withdrawn' then true
    when from_status = 'saved' then to_status = 'preparing'
    when from_status = 'preparing' then to_status = 'ready'
    when from_status = 'ready' then to_status = 'applied'
    when from_status = 'applied' then to_status = 'interview'
    when from_status = 'interview' then to_status = 'result'
    else false
  end;
$$;

create or replace function public.enforce_application_status_transition()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from old.status
     and not public.application_can_move(old.status, new.status) then
    raise exception 'transisi status lamaran tidak sah: % -> %', old.status, new.status
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_applications_status_guard on public.applications;
create trigger trg_applications_status_guard
  before update of status on public.applications
  for each row execute function public.enforce_application_status_transition();

revoke all on function public.application_can_move(text, text) from public;
grant execute on function public.application_can_move(text, text) to authenticated, service_role;