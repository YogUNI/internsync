-- Expand public.feedback target_type CHECK constraint to allow privacy-safe
-- assistant consultation feedback ('assistant') — vote + intent/doc_id only (MAT-23).

alter table public.feedback
  drop constraint if exists feedback_target_type_check;

alter table public.feedback
  add constraint feedback_target_type_check
  check (target_type in ('extraction', 'eligibility', 'practice', 'assistant'));
