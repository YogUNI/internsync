-- Batch G3.2B (ADR 0017):
-- Tambah kolom opsional `avatar_data_url` (foto profil terkompresi lokal browser,
-- 100% opsional & tetap di bawah RLS privat/publik `portfolios`).

alter table public.portfolios
  add column if not exists avatar_data_url text;
