-- Add structured experiences/projects column to profiles (ADR 0014, docs/04).
-- Each element is a compact JSON object: { title, organization, period, highlight }.

alter table public.profiles
  add column if not exists experiences jsonb not null default '[]'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_experiences_is_array;

alter table public.profiles
  add constraint profiles_experiences_is_array
  check (jsonb_typeof(experiences) = 'array' and jsonb_array_length(experiences) <= 12);
