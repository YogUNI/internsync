# CHANGELOG
Format: tanggal — tingkat (A/B/C) — ringkasan — dokumen terdampak.

- 2026-12 — v1.0 — Paket spesifikasi awal: tanpa pihak kampus; Supabase; engine bertingkat; Ruang Latihan bertahap; palet resmi — semua dokumen.
- 2026-12-15 — B — Tailwind v4: `design/tokens.css` diimpor langsung dan dipetakan via `@theme inline` di `apps/web/app/globals.css` (tanpa `tailwind.config.ts`/preset); shadcn/ui Radix preset nova (tanpa mode gelap); skrip web `test` + `typecheck` — `docs/02`, `docs/06`, `docs/10`, `docs/adr/0001-tailwind-v4-dan-shadcn.md`.
- 2026-12-15 — B — API memakai `PyJWT[crypto]` (bukan `python-jose`); `SUPABASE_JWT_SECRET` ditambahkan ke `.env.example`; perintah scaffold API diperbaiki (`--app --no-package --python 3.12`) — `docs/02`, `docs/10`, `docs/adr/0002-pyjwt-untuk-verifikasi-jwt.md`.
- 2026-12-15 — B — Paket AI memakai layout `packages/ai/src/internsync_ai/` (uv), `jsonschema` sebagai dev dep untuk tes kontrak model, `Field[T]` PEP 695; API bergantung editable ke paket AI — `docs/02`, `docs/10`, `docs/adr/0003-layout-paket-ai-dan-jsonschema.md`.
- 2026-12-15 — B — Supabase lokal CLI v3: `supabase/config.jsonc` + `local_smtp`/Mailpit, `site_url` `http://localhost:3000`; kunci baru `publishable`/`secret`; JWKS ES256 lokal; seed lokal + migrasi `init` + tipe TypeScript dihasilkan — `docs/02`, `docs/04`, `docs/10`, `docs/adr/0004-supabase-lokal-cli-v3.md`.
- 2026-12-15 — A — Workflow CI GitHub Actions (`web`, `api` + job `ai`, `eval` placeholder) memakai `actions/checkout@v7`, `pnpm/setup@v3`, `astral-sh/setup-uv@v10.4.2`; proteksi `main` aktif (required checks `web/api/ai/eval-smoke`) — `docs/10` 0.6.
- 2026-12-15 — A — Kebersihan Fase 0: `.pre-commit-config.yaml` (ruff, eslint, gitleaks), `apps/api/Dockerfile` multi-stage non-root, `docker-compose.yml` + healthcheck, `.dockerignore`, perintah nyata di `AGENTS.md` — `docs/10` 0.7.
