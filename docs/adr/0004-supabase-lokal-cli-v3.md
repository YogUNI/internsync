# 0004 — Supabase lokal (CLI v3): config.jsonc, kunci publishable/secret, JWKS ES256

- Tanggal: 2026-12-15
- Status: diputuskan
- Konteks: `supabase init` pada Supabase CLI 3.6.0 menulis `supabase/config.jsonc` (bukan `config.toml`),
  memakai `local_smtp` (UI Mailpit di `http://127.0.0.1:54324`) dengan `site_url` default
  `http://127.0.0.1:3000`, dan menerbitkan kunci baru `sb_publishable_…` / `sb_secret_…` selain
  `anon`/`service_role` lama (deprecated awal 2027). Stack lokal juga menyajikan JWKS ES256 di
  `http://127.0.0.1:54321/auth/v1/.well-known/jwks.json`.
- Opsi yang dipertimbangkan:
  - A. Tetap memakai kunci `anon`/`service_role` lama dan hanya HS256 secret.
  - B. Memakai kunci baru `publishable`/`secret` dan verifikasi JWKS ES256 untuk lokal maupun hosted;
    secret HS256 dipertahankan sebagai fallback legacy.
- Keputusan: **Opsi B**. Nama variabel env tidak diubah (`NEXT_PUBLIC_SUPABASE_ANON_KEY` berisi
  publishable key; `SUPABASE_SERVICE_ROLE_KEY` berisi secret key). `auth.site_url` diset
  `http://localhost:3000` dan `additional_redirect_urls` mencakup `http://localhost:3000/**` dan
  `http://127.0.0.1:3000/**`.
- Alasan: mengikuti arah Supabase (kunci lama dipensiunkan 2027) dan verifikasi JWT seragam antara
  stack lokal dan proyek hosted baru (keduanya ES256 + JWKS).
- Konsekuensi: `docs/02` §5–§6, `docs/04` §6–§7, `docs/10` 0.5 & 1.2 diperbarui; seed lokal berisi
  pengguna `uji@internsync.test` (kata sandi lokal `password123`); catatan operasional: container
  `supabase_vector_internsync` melakukan restart loop di Docker Desktop Windows (gagal menghubungi
  Docker API IPv6) — hanya memengaruhi log shipper/analytics, bukan DB/Auth/Storage; pantau atau
  matikan `analytics` bila mengganggu.
- Dokumen yang diperbarui: `docs/02-arsitektur.md`, `docs/04-database-supabase.md`,
  `docs/10-rencana-eksekusi.md`, `CHANGELOG.md`.
