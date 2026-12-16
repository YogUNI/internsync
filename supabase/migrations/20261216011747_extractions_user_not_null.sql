-- Mode tamu tidak menulis baris `extractions` (ADR 0005).
-- Baris hanya dibuat saat pengguna login lalu mengonfirmasi tiket ekstraksi.
alter table public.extractions alter column user_id set not null;

-- Cache ekstraksi hanya per pengguna (bukan lintas pengguna).
create index if not exists extractions_user_hash_idx
  on public.extractions (user_id, text_hash);