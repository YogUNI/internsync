-- Papan lamaran fleksibel (docs/11 C18, docs/22 Step 1):
-- Mahasiswa boleh memindahkan lamaran maju ke tahap aktif mana pun (mis. saved -> applied),
-- mengoreksi mundur bila salah geser, mengembalikan `result` ke `interview` bila keliru,
-- serta memulihkan `withdrawn` kembali ke `saved` ("Tersimpan").
-- Trigger `trg_applications_sync_reminders` otomatis menyesuaikan pengingat H-7/H-3/H-1.

create or replace function public.application_can_move(from_status text, to_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when from_status = to_status then false
    when from_status in ('saved', 'preparing', 'ready', 'applied', 'interview')
      then to_status in ('saved', 'preparing', 'ready', 'applied', 'interview', 'result', 'withdrawn')
    when from_status = 'result'
      then to_status = 'interview'
    when from_status = 'withdrawn'
      then to_status = 'saved'
    else false
  end;
$$;

revoke all on function public.application_can_move(text, text) from public;
grant execute on function public.application_can_move(text, text) to authenticated, service_role;
