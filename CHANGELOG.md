# CHANGELOG
Format: tanggal — tingkat (A/B/C) — ringkasan — dokumen terdampak.

- 2026-12 — v1.0 — Paket spesifikasi awal: tanpa pihak kampus; Supabase; engine bertingkat; Ruang Latihan bertahap; palet resmi — semua dokumen.
- 2026-12-15 — B — Tailwind v4: `design/tokens.css` diimpor langsung dan dipetakan via `@theme inline` di `apps/web/app/globals.css` (tanpa `tailwind.config.ts`/preset); shadcn/ui Radix preset nova (tanpa mode gelap); skrip web `test` + `typecheck` — `docs/02`, `docs/06`, `docs/10`, `docs/adr/0001-tailwind-v4-dan-shadcn.md`.
- 2026-12-15 — B — API memakai `PyJWT[crypto]` (bukan `python-jose`); `SUPABASE_JWT_SECRET` ditambahkan ke `.env.example`; perintah scaffold API diperbaiki (`--app --no-package --python 3.12`) — `docs/02`, `docs/10`, `docs/adr/0002-pyjwt-untuk-verifikasi-jwt.md`.
- 2026-12-15 — B — Paket AI memakai layout `packages/ai/src/internsync_ai/` (uv), `jsonschema` sebagai dev dep untuk tes kontrak model, `Field[T]` PEP 695; API bergantung editable ke paket AI — `docs/02`, `docs/10`, `docs/adr/0003-layout-paket-ai-dan-jsonschema.md`.
- 2026-12-15 — B — Supabase lokal CLI v3: `supabase/config.jsonc` + `local_smtp`/Mailpit, `site_url` `http://localhost:3000`; kunci baru `publishable`/`secret`; JWKS ES256 lokal; seed lokal + migrasi `init` + tipe TypeScript dihasilkan — `docs/02`, `docs/04`, `docs/10`, `docs/adr/0004-supabase-lokal-cli-v3.md`.
- 2026-12-15 — A — Workflow CI GitHub Actions (`web`, `api` + job `ai`, `eval` placeholder) memakai `actions/checkout@v7`, `pnpm/setup@v3`, `astral-sh/setup-uv@v10.4.2`; proteksi `main` aktif (required checks `web/api/ai/eval-smoke`) — `docs/10` 0.6.
- 2026-12-15 — A — Kebersihan Fase 0: `.pre-commit-config.yaml` (ruff, eslint, gitleaks), `apps/api/Dockerfile` multi-stage non-root, `docker-compose.yml` + healthcheck, `.dockerignore`, perintah nyata di `AGENTS.md` — `docs/10` 0.7.
- 2026-12-16 — B — Mode tamu: tiket ekstraksi JWT stateless (60 menit, tanpa baris DB); endpoint `POST /v1/extractions/confirm`; `extractions.user_id` NOT NULL + indeks cache per pengguna; bobot soft `pengalaman` dihapus — `docs/01`, `docs/02`, `docs/03`, `docs/04`, `docs/05`, `docs/08`, `docs/11`, `schema/001_init.sql`, migrasi `20261216011747`, `docs/adr/0005-mode-tamu-tiket-ekstraksi.md`.
- 2026-12-16 — A — Fase 1.1: klien Supabase web (`lib/supabase/server.ts`, `client.ts`), `proxy.ts` (Next 16) untuk refresh sesi, `lib/env.ts`, halaman `/masuk` status tamu — `docs/02`, `docs/10`.
- 2026-12-16 — B — Fase 1.2: magic link (`/masuk` + `/auth/callback`), skema Zod & copy Indonesia, keadaan "Cek emailmu" + kirim ulang 60 detik, seed GoTrue diperbaiki (token string kosong) — `docs/04`, `docs/10`.
- 2026-12-16 — A — Fase 1.3: shell aplikasi `(app)` (header desktop, tab bar mobile), penjaga rute `requireUser` + `safeNextPath`, `/beranda` terbuka untuk tamu — `docs/10`.
- 2026-12-16 — B — Fase 1.4: onboarding `/mulai` 3 langkah (studi, keterampilan, dokumen), `upsert profiles` via RLS, saran skill dari `skills.json` hasil generator, normalisasi & validasi semester — `docs/10`.
- 2026-12-16 — B — Fase 1.5: halaman Akun (edit profil, 3 saklar persetujuan append-only `policy_version=v1`, `DataFlowNote`, tombol ekspor/hapus nonaktif) — `docs/10`.
- 2026-12-16 — A — Fase 1.6: tes RLS dua pengguna (`apps/api/tests/integration/test_rls.py`) untuk `profiles`, `consents`, `applications`, `tasks`; job CI `rls` dengan Supabase lokal — `docs/10`, `.github/workflows/api.yml`.
- 2026-12-16 — A — Fase 2.1: `check:tokens` menolak hex di web (CI + make), cincin fokus global `--focus`, verifikasi `prefers-reduced-motion` — `docs/10`.
- 2026-12-16 — B — Fase 2.2: primitif shadcn bertoken (`Button`, `Input`, `Textarea`, `Tabs`, `Dialog`, `Sheet` bottom, `Switch`, `Accordion`, `Skeleton`, `Progress`, `Toast` sendiri), semua target ≥44 px, halaman contoh `/dev/ui` — `docs/10`.
- 2026-12-16 — B — Fase 2.3: komponen domain (chip, kartu bidang, sorotan bukti, kriteria, banner, tugas, timeline, metrik, tempel, keadaan kosong/galat), tes komponen jsdom, demo `/dev/ui` — `docs/10`, `docs/adr/0006-jsdom-untuk-tes-komponen.md`.
- 2026-12-16 — B — Fase 2.4: layar S0 (panel merek 40 %, kartu contoh miring 2°, kotak tempel + keadaan "Membaca…", lamaran terakhir kosong) responsif 360–1280 px — `docs/10`.
- 2026-12-16 — A — Fase 2.5: tinjauan desain (axe 0 pelanggaran di 5 rute; teks 11→12 px; logo/avatar 36→44 px) — `docs/10`.
- 2026-12-16 — A — Fase 3.1: penguatan model ekstraksi (validator `Evidence`, independence `empty_requirements`, round-trip JSON vs skema) — `docs/10`.
- 2026-12-16 — B — Fase 3.2: normalizer semester/IPK/tanggal/durasi/dokumen + pencocokan jurusan & keterampilan dari taksonomi, 112 kasus uji baru (termasuk rentang en-dash dan alias KHS) — `docs/10`.
- 2026-12-16 — A — Fase 3.3: Tier 1 regex per bidang dengan offset bukti asli, normalizer terhubung, 15 fixture lowongan + 34 tes — `docs/10`.
- 2026-12-16 — A — Fase 3.4: pra-pemrosesan (clean HTML/Unicode, deteksi bahasa id/en/mixed, segmentasi 1500/150, redaksi PII, hash cache) + 32 tes — `docs/10`.
- 2026-12-17 — A — CI `rls`: hapus `supabase db reset` setelah `start` (restart container balapan → `EADDRINUSE:54324`) — `docs/10`, `.github/workflows/api.yml`.
- 2026-12-17 — A — Fase 3.5: pengambil tautan aman (anti-SSRF per hop, maks 3 redirect/10 dtk/2 MB, trafilatura, deteksi login, `link_unreadable`) + 17 tes; httpx untuk paket AI (ADR 0007) — `docs/10`.
- 2026-12-17 — A — Fase 3.6: klien LLM (protokol, OpenAI-compatible, retry tenacity ADR 0008, streaming), FakeLLMClient, harga & anggaran harian; env `LLM_BASE_URL` — `docs/10`, `apps/api/.env.example`.
- 2026-12-17 — A — Fase 3.7: Tier 3 (render prompt, validasi Pydantic, retry sekali), `verify_evidence` (kutipan persis/fuzzy ≥90), router Tier 1→Tier 3 + merge numerik, normalisasi nilai Tier 3, 23 tes — `docs/10`.
