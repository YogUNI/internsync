-- Kunci unik peta persiapan: satu baris per (application, template_key).
-- Baris tugas buatan pengguna punya template_key NULL; NULL tidak pernah sama
-- dengan NULL di Postgres, jadi indeks ini tidak membatasi baris pengguna.
-- Sengaja tanpa WHERE: ON CONFLICT (application_id, template_key) butuh indeks
-- unik penuh agar bisa dipakai PostgREST sebagai arbiter.
create unique index if not exists tasks_application_template_key
  on public.tasks (application_id, template_key);