# 10 — Rencana Eksekusi (langkah demi langkah)

Dokumen ini adalah daftar kerja untuk agen dan tim. Aturan:
- Kerjakan **berurutan per fase**; fase dengan label "paralel" boleh berjalan bersamaan.
- Satu langkah = satu cabang (`feat/<fase>.<langkah>-<slug>`) = satu PR kecil. Tulis tes lebih dulu untuk logika inti.
- Sebelum memulai langkah, baca dokumen yang disebut di "Baca". Bila ambigu: pakai **Default**, catat di `docs/11-pertanyaan-terbuka.md`, lanjut.
- Setiap langkah punya **Hasil** (apa yang ada setelah selesai) dan **Verifikasi** (cara membuktikan).
- Perkiraan waktu untuk tim 4 orang; sesuaikan.

Peta peran (usulan): Gogoy/Yoga = backend, AI, data, evaluasi; Mahardika = frontend; Devi = desain dan komponen visual; Caca = data, survei, uji pengguna, proposal.

---
## FASE 0 — Fondasi repo dan tooling (1–2 hari)
**Baca:** `AGENTS.md`, `02-arsitektur.md`.

### 0.1 Inisialisasi monorepo
1. `git init`; buat struktur folder sesuai `02` §5 (kosong dengan `.gitkeep`).
2. Salin isi zip ini ke root (docs/, design/, schema/, prompts/, .agents/, AGENTS.md).
3. Buat `.gitignore` (node_modules, .next, .venv, __pycache__, .env*, supabase/.branches, eval/reports/*.local.*), `.editorconfig`, `Makefile` kosong.
4. `pnpm-workspace.yaml` berisi `apps/*`.
**Hasil:** repo dengan struktur. **Verifikasi:** `git status` bersih setelah commit awal.

### 0.2 Scaffold web (Mahardika)
1. `pnpm create next-app@latest apps/web --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-pnpm --no-agents-md` (Tailwind v4, tanpa `tailwind.config.ts`; `apps/web` harus bebas `.env.example` saat scaffold, atau pakai `--skip-install` lalu `pnpm install` dari root).
2. Pasang: `pnpm --filter web add @supabase/supabase-js @supabase/ssr @tanstack/react-query react-hook-form zod @hookform/resolvers lucide-react motion clsx tailwind-merge` dan dev: `vitest @testing-library/react @testing-library/jest-dom @playwright/test @axe-core/playwright openapi-typescript`.
3. Inisialisasi shadcn/ui non-interaktif: `cd apps/web && pnpm dlx shadcn@latest init -b radix -p nova -y --no-monorepo`; timpa `app/globals.css` dengan token INTERNSYNC (hapus blok `.dark`; mode gelap tidak ada di MVP).
4. `app/globals.css` mengimpor `design/tokens.css` langsung (`@import "../../../design/tokens.css"`) dan memetakannya lewat `@theme inline`. Jangan menyalin token dan jangan memakai `design/tailwind.preset.ts` (hanya rujukan lama).
5. Muat font dengan `next/font/google`: Sora (600), Public Sans (400,500,600), IBM Plex Mono (400); `display: 'swap'`, subset `latin`.
6. Halaman placeholder Beranda "INTERNSYNC". Skrip: `dev`, `build`, `lint`, `test`, `typecheck`.
**Hasil:** web berjalan di `localhost:3000`. **Verifikasi:** `pnpm --filter web build` sukses; font dan warna token terlihat.

### 0.3 Scaffold API (Yoga)
1. `cd apps/api && uv init --app --no-package --python 3.12 --name internsync-api` (layout `app/`, bukan `src/`; selalu pakai `--python 3.12`). Tambah: `uv add fastapi "uvicorn[standard]" pydantic pydantic-settings sqlalchemy asyncpg httpx tenacity structlog "pyjwt[crypto]" slowapi` dan dev: `uv add --dev pytest pytest-asyncio httpx ruff mypy`.
2. `app/main.py`: FastAPI, CORS dari `ALLOWED_ORIGINS`, router versi `/v1`, `/healthz`, `/readyz`.
3. `app/config.py`: `Settings` (pydantic-settings) memuat env di `02` §6.
4. Penangan galat global menghasilkan `application/problem+json` dengan `code` dan `request_id` (middleware).
5. Konfigurasi `ruff` (line-length 100) dan `mypy --strict` pada `app/`.
**Hasil:** `uv run uvicorn app.main:app --reload` hidup. **Verifikasi:** `GET /healthz` → 200; `uv run pytest` lulus (1 tes); `ruff` dan `mypy` bersih.

### 0.4 Scaffold paket AI (Yoga)
1. `cd packages/ai && uv init --package --python 3.12 --name internsync-ai --vcs none` (layout `src/internsync_ai/`; kosongkan `[project.scripts]`). Tambah: `uv add rapidfuzz dateparser trafilatura beautifulsoup4 lingua-language-detector pyyaml pydantic` dan dev: `uv add --dev pytest ruff mypy jsonschema`.
2. Subpaket kosong: `preprocess normalize tier1_rules tier3_llm skills eligibility plan eval`.
3. Di `apps/api` tambahkan dependensi path ke paket AI (`cd apps/api && uv add --editable ../../packages/ai`).
4. Model dasar di `internsync_ai/models.py`: `Evidence`, `Field[T]`, `JobRequirements` (17 bidang) mengikuti `schema/extraction.schema.json`, plus `empty_requirements()`; tes kesesuaian dengan skema JSON memakai `jsonschema`.
**Hasil:** paket dapat diimpor dari API. **Verifikasi:** `cd packages/ai && uv run pytest` lulus; `cd apps/api && uv run python -c "from internsync_ai.models import JobRequirements"` bekerja.

### 0.5 Supabase lokal
1. `npx supabase@3.6.0 init` (di root; menulis `supabase/config.jsonc` v3 dengan `local_smtp`). Set `auth.site_url` ke `http://localhost:3000` dan `additional_redirect_urls` ke `http://localhost:3000/**`, lalu `npx supabase@3.6.0 start` (butuh Docker; pull image pertama lama).
2. `npx supabase@3.6.0 migration new init`; isi dengan `schema/001_init.sql`; `npx supabase@3.6.0 db reset`.
3. Buat `supabase/seed.sql` (lihat `04` §7). Bangkitkan tipe: `npx supabase@3.6.0 gen types typescript > apps/web/lib/supabase/database.types.ts` (tanpa `--local` di v3).
4. Catat URL lokal dan kunci (`PUBLISHABLE_KEY` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SECRET_KEY` → `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `JWKS_URL`) di `.env.local` dan `.env` (jangan commit).
**Hasil:** database lokal dengan seluruh tabel dan RLS. **Verifikasi:** `supabase db reset` tanpa galat; semua tabel ada di Studio; RLS aktif; `curl http://127.0.0.1:54321/auth/v1/.well-known/jwks.json` mengembalikan kunci ES256.

### 0.6 CI (GitHub Actions)
1. `.github/workflows/web.yml`: `actions/checkout@v7`, `pnpm/setup@v3` (`runtime: node@22`, pnpm dari `packageManager`, `require-lockfile: true`), lalu `lint`, `typecheck`, `test`, `build`.
2. `.github/workflows/api.yml`: job `api` (`uv sync --frozen`, `ruff`, `mypy app`, `pytest`) dan job `ai` (`uv sync --frozen`, `ruff`, `mypy src`, `pytest`) dengan `astral-sh/setup-uv@v10.4.2` (uv 0.12.16; tidak ada tag mengambang `v10`). Tes integrasi dengan Supabase lokal via `supabase/setup-cli@v3` ditambahkan saat tes RLS ada (Fase 1.6).
3. `.github/workflows/eval.yml`: placeholder kondisional — menjalankan `make eval-smoke` bila `eval/harness.py` ada; selain itu mencetak pesan (diisi di Fase 7).
4. Proteksi cabang `main`: wajib CI hijau (status check `web`, `api`, `ai`, `eval-smoke`). Sudah disetel 2026-12-15: `strict: true`, force-push dan hapus cabang diblokir, admin tidak dipaksa.
**Verifikasi:** PR percobaan menghasilkan semua job hijau.

### 0.7 Kebersihan dan rahasia
1. `.env.example` untuk web dan API (tanpa nilai) — sudah ada; API memuat `SUPABASE_JWT_SECRET`.
2. `pre-commit` dengan ruff (apps/api, packages/ai), eslint (apps/web), dan gitleaks (`gitleaks git --pre-commit --staged --redact`). Di Windows: unduh biner gitleaks ke `%USERPROFILE%\bin`, pasang `pre-commit` lewat `uv tool install pre-commit`, lalu `pre-commit install`.
3. Perbarui `AGENTS.md` bagian "Perintah" dengan perintah nyata.
4. `apps/api/Dockerfile` (multi-stage, non-root) dan `docker-compose.yml` (api, healthcheck `/healthz`).
**Selesai Fase 0 bila:** web, API, paket AI, Supabase lokal, CI, dan image API semua hijau.

---
## FASE 1 — Autentikasi dan profil (2 hari)
**Baca:** `04` §4, `01` F6, `06` S1 dan S10.

### 1.1 Klien Supabase di web
1. `lib/supabase/server.ts` (Server Components/Actions/Route Handlers) dan `client.ts` (browser, satu instance per tab) memakai `@supabase/ssr` (cookie); `lib/env.ts` memvalidasi env publik.
2. `proxy.ts` (Next 16 menggantikan `middleware.ts` yang deprecated) menyegarkan sesi di setiap permintaan; matcher mengecualikan aset statis.
3. Tipe `Database` dari `lib/supabase/database.types.ts`; data dinamis dibungkus `<Suspense>` + `await connection()` supaya `next build` tidak membutuhkan Supabase hidup.
**Verifikasi:** `pnpm --filter web build` lulus dengan dan tanpa env Supabase; `/masuk` merender status tamu (`auth.getUser()` null) tanpa error.

### 1.2 Halaman Masuk (magic link)
1. Rute `/masuk`: formulir email (React Hook Form + Zod, skema `lib/auth/email.ts`, salinan di `lib/copy/auth.ts`), `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })` dengan `emailRedirectTo = `${origin}/auth/callback``.
2. Rute `/auth/callback` (route handler) menukar `code` menjadi sesi lewat `exchangeCodeForSession`; `next` divalidasi agar hanya path internal (`/…`, bukan `//…`); gagal → `/masuk?error=link_tidak_valid`.
3. Keadaan "Cek emailmu" dengan tombol kirim ulang (jeda 60 detik), tombol ganti email, dan pesan galat ramah; status diumumkan lewat `role="alert"`.
4. Konfigurasi Supabase Auth lokal (`supabase/config.jsonc`: `site_url`, `additional_redirect_urls`); Mailpit lokal (`http://127.0.0.1:54324`) menerima email uji; seed mengisi kolom token GoTrue dengan string kosong (bukan NULL).
**Verifikasi:** E2E Playwright (Edge): isi email → "Cek emailmu" → ambil tautan dari Mailpit API → klik tautan → redirect ke `/` (hanya terjadi bila exchange sukses) → cookie alur PKCE terlihat; kode tidak valid → `/masuk?error=link_tidak_valid` dan pesan tampil.

### 1.3 Shell aplikasi
1. Grup rute `app/(app)` dengan layout shell: header desktop (logo, Beranda/Papan/Latihan, avatar atau tombol Masuk), tab bar mobile 4 tab dengan safe-area, konten maks 1200 px.
2. `/beranda` terbuka untuk tamu (menampilkan ajakan masuk); `/papan`, `/latihan`, `/akun` memakai `requireUser(next)` → redirect `/masuk?next=…`. `next` divalidasi `safeNextPath` dan diteruskan lewat `emailRedirectTo` + `/auth/callback`.
3. Saat dev gunakan satu hostname (`http://localhost:3000`, sama dengan `auth.site_url`); jangan mencampur `127.0.0.1` karena cookie sesi terikat host.
**Verifikasi:** E2E Playwright viewport 390×844: tamu `/beranda` melihat status mode tamu + tab bar; tamu `/papan` → `/masuk?next=%2Fpapan`; setelah magic link → `/papan`, avatar tampil, tab Papan aktif.

### 1.4 Onboarding profil (3 langkah)
1. Rute `/mulai` (dijaga `requireUser("/mulai")`): langkah 1 program studi (teks bebas, maks 120) dan semester 1–14 (boleh "Belum tahu"); langkah 2 keterampilan (chip dari `apps/web/lib/data/skills.json` + input bebas, maks 20, dinormalisasi huruf kecil & dedupe); langkah 3 dokumen yang dimiliki (8 centang).
2. `apps/web/lib/data/skills.json` dihasilkan dari `schema/skills_taxonomy.yaml` dengan `cd packages/ai && uv run python ../../apps/web/scripts/generate-skills.py` (dijalankan manual; belum masuk build). Simpan lewat `upsert` klien ke `profiles` (RLS `profiles_own`), prefill dari baris yang ada, "Lewati dulu" menuju `/beranda`, galat simpan di `role="alert"`.
3. Salinan `apps/web/lib/copy/onboarding.ts`, indikator "Langkah n dari 3", target sentuh 44 px, warna hanya token.
**Verifikasi:** unit `apps/web/lib/profile/schema.test.ts` (semester 0/15/1.5/abc ditolak, 1/14/kosong diterima; skill dinormalisasi & dibatasi 20); E2E: tamu `/mulai` → `/masuk?next=%2Fmulai` → magic link → isi 3 langkah → `/beranda`; baris `profiles` = `Sistem Informasi | 4 | {copywriting,canva,figma,fotografi} | {cv,portofolio}`.

### 1.5 Halaman Akun (bagian profil dan persetujuan)
1. `/akun` (dijaga `requireUser`): form profil (program studi, semester, keterampilan dipisah koma, 8 dokumen) dengan prefill; simpan `upsert profiles` + notifikasi "Profil tersimpan."
2. Tiga saklar persetujuan (`role="switch"`): setiap perubahan menulis baris **baru** `consents` (`purpose`, `policy_version = "v1"` dari `lib/consents.ts`, `granted`); riwayat append-only, status terakhir per tujuan yang ditampilkan. `DataFlowNote` navy menjelaskan data yang dikirim ke AI dan bahwa profil tidak pernah dikirim.
3. Ekspor dan hapus akun hanya tombol nonaktif bertanda "Segera" (Fase 6).
**Verifikasi:** unit `lib/consents.test.ts` (default false, baris terbaru menang, purpose tak dikenal diabaikan) + `buildProfilePayload`; E2E: tamu `/akun` → `/masuk?next=%2Fakun` → magic link → prefill `Sistem Informasi | 4` → ubah semester 5 & skill → toggle "Simpan teks lowongan" (f→t) dan "Pengingat tenggat" (t→f) → baris `consents` baru `policy_version=v1`; tombol ekspor/hapus nonaktif.

### 1.6 Tes RLS
Tes integrasi `apps/api/tests/integration/test_rls.py` (pytest) dengan dua pengguna yang dibuat lewat Admin API + login password: A tidak bisa membaca/menulis `profiles`, `consents`, `applications`, `tasks` milik B (select lintas pengguna kosong, insert dengan `user_id` orang lain → 403, update baris orang lain → 0 baris, status milik A tidak berubah).
Jalankan lokal: `npx supabase start`, lalu export `SUPABASE_URL`/`SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` dari `supabase status -o env`; tanpa ketiganya tes di-skip sehingga job `api` tetap hijau.
CI job `rls` (`.github/workflows/api.yml`): `supabase/setup-cli@v3` → `supabase start` (migrasi + seed otomatis di runner bersih; **tanpa** `db reset` karena restart container balapan dan pernah gagal `EADDRINUSE:54324`) → `pytest tests/integration -q`.
**Verifikasi:** `uv run pytest -q` dengan env = 8 passed; tanpa env = 5 passed, 3 skipped; job CI `rls` hijau.
**Selesai Fase 1 bila:** masuk, onboarding, akun berfungsi dan tes RLS hijau.

---
## FASE 2 — Sistem desain dan komponen (3 hari, paralel dengan Fase 1 dan 3)
**Baca:** `06` seluruhnya, `design/reference/ui-board.html`.

### 2.1 Fondasi gaya
1. `pnpm --filter web check:tokens` (`apps/web/scripts/check-tokens.mjs`) menolak warna hex di `app/`, `components/`, `lib/` (`.ts/.tsx/.js/.jsx/.mjs/.css`); dijalankan di job CI `web` dan `make lint`.
2. Cincin fokus global di `globals.css`: `:where(a, button, input, select, textarea, summary, [role="switch"], [tabindex]):focus-visible { outline: none; box-shadow: var(--focus) }`; token `--shadow-focus` dipetakan dari `--focus`, utilitas fokus ad-hoc di form dihapus.
3. `prefers-reduced-motion` sudah global di `design/tokens.css` (animasi & transisi dimatikan); tidak ada aturan tambahan.
**Verifikasi:** `check-tokens` OK; fixture berisi `#ff0000` → exit 1 (fixture dihapus); Playwright: Tab ke `#email` dan tombol submit → `box-shadow: rgb(142,205,245) 0 0 0 3px, rgb(16,42,86) 0 0 0 5px`, `outline-style: none`; konteks `reducedMotion: "reduce"` → `transition-duration: 0s`, `animation-name: none`.

### 2.2 Primitif (shadcn dimodifikasi)
`apps/web/components/ui/` dari CLI shadcn (registry radix-nova), lalu disesuaikan token:
1. `Button`: varian `primary` (`bg-action`/`hover:bg-action-hover`), `outline` (border navy), `ghost`, `destructive`, `link`; ukuran `default` 44 px, `sm` 44 px, `lg` 48 px, `icon` 44×44. Tidak ada ring bawaan—cincin fokus dari aturan global `--focus`.
2. `Input` tinggi 44 px, `Textarea` min 112 px, `Switch` area sentuh 44×48 dengan track 24×44 (thumb 20 px), `Tabs` trigger 44 px, `Accordion` trigger min 44 px, `Progress` track `bg-line` + indikator `bg-blue`, `Skeleton` `bg-cloud`.
3. `Dialog` overlay `bg-navy/40`, panel putih border `line`, maks 448 px, tombol tutup 44 px; `Sheet` default `side="bottom"` (max 85vh, sudut atas membulat, `safe-area-inset-bottom`), varian kiri/kanan/atas tetap ada.
4. `Toast`: implementasi sendiri (`components/ui/toast.tsx`, `ToastProvider` di root layout, `role="status"`, 4 detik) — bukan sonner, agar tidak menambah dependensi baru (tidak perlu ADR).
5. Halaman contoh `/dev/ui` hanya ikut bila build dengan `INTERNSYNC_DEV_UI=1`; build biasa (CI/produksi) menghasilkan 404. Halaman ini memuat semua primitif untuk verifikasi terukur; `akun` memakai `Switch` yang sama.
**Verifikasi (Playwright, computed style):** build `INTERNSYNC_DEV_UI=1`: tinggi `btn-*`, `input`, `switch`, `tab`, `accordion`, `dialog-open` = 44,0 px; `textarea` 112 px; `btn-primary` `rgb(31,99,214)`; border outline `rgb(16,42,86)`; skeleton `rgb(234,244,255)`; indikator progress `rgb(40,120,240)` dengan transform −40% (60% terisi); track switch `rgb(31,99,214)` → `rgb(184,207,238)`; dialog 448×101; sheet menempel bawah (bottom 844 pada viewport 390×844, lebar 390); toast, akordeon, tab, dan cincin fokus tombol lolos. Build tanpa flag: `/dev/ui` → 404, `/masuk` → 200.

### 2.3 Komponen domain statis (data contoh)
`apps/web/components/domain/`: `StatusChip` (tone ok/warn/danger/neutral), `FieldCard` (label, nilai, kutipan, chip, tombol ubah), `EvidenceText` (rentang sorotan `start/end`, `tabIndex`, hover/fokus, `bg-hl`/`bg-hl-strong`), `CriterionRow` (gutter status + alasan + tautan), `EligibilityBanner` (tepi kiri 6 px per tone), `TaskItem` (centang 44 px, chip mendesak, label sumber), `RouteTimeline` (vertikal/horizontal, status done/now/next), `MetricBar` (nilai 0–100, `aria-valuenow`), `PasteBox` (penghitung karakter, peringatan batas), `EmptyState`, `ErrorState`; `DataFlowNote` sudah ada sejak 1.5.
Demo di `/dev/ui` memuat semua komponen dengan data contoh (interaktif: centang tugas, ketik di PasteBox, ubah bidang → toast). Tes komponen di `components/domain/domain.test.tsx` (jsdom, `@testing-library/react`; ADR 0006): label chip, kartu bidang + callback, sorotan bukti + fokus, centang tugas, batas MetricBar, penghitung PasteBox, banner, status timeline.
**Verifikasi:** 9 tes komponen lulus (total 28 tes web); Playwright `/dev/ui`: warna chip `rgb(221,244,234)/rgb(252,239,210)/rgb(251,227,222)/rgb(234,244,255)`, `<mark>` aktif `rgba(142,205,245,0.75)` dan pasif `0.45`, banner `border-left: 6px rgb(138,90,0)`, checkbox 44×44 dan berubah `aria-checked`, MetricBar 72% (rasio 0,72), penghitung `4 / 200 karakter`, timeline `now,next,next`, toast ubah bidang tampil.
**Rincian `EvidenceText`:** menerima `text` dan `highlights: {id, start, end}[]`; memecah teks menjadi segmen; segmen bersorotan dibungkus `<mark>` dengan `data-highlight-id`; `activeId` memakai `--hl-strong`; `onHighlightFocus(id)` dipanggil saat fokus/hover; dapat difokus dengan Tab (`tabIndex=0`). Rentang tidak valid (di luar teks atau `end <= start`) diabaikan.
**Rincian `RouteTimeline`:** menerima `items: {key,label,date,state}[]` dengan `state` `done/now/next` dan `orientation` vertikal/horizontal. Penurunan otomatis dari `tasks` + `deadline` (skala waktu, warna `--warn` untuk tonggak lewat) dikerjakan di Fase 5 saat data papan tersedia; di 2.3 komponen tetap statis dengan data contoh.

### 2.4 Layar S0 statis
`app/page.tsx` (server) + `app/_components/s0-workbench.tsx` (klien) mengikuti `06` S0:
1. Desktop `lg:grid-cols-[40%_60%]`: panel merek `bg-navy` 40% berisi logo, eyebrow mono, judul 40 px, satu kalimat pendukung, dan kartu contoh putih `rotate-2` + `shadow-float` (chip "Layak", tiga baris syarat, kutipan `bg-hl`).
2. Panel Cloud: nav ringkas (Beranda/Papan/Latihan + tombol Masuk; tautan teks disembunyikan di bawah `sm`), judul kerja, `PasteBox` label "Lowongan" (min 160 px, minimal 40 karakter), tombol "Baca lowongan" 44 px, tautan "atau unggah poster", lalu "Lamaran terakhir" dengan `EmptyState`.
3. Mikro-interaksi: tombol berubah "Membaca…" + bilah progres tipis 900 ms, lalu toast "Ekstraksi otomatis menyusul di Fase 3" (endpoint nyata di Fase 3); unggah poster juga toast "segera hadir". Mobile: panel navy jadi header ringkas (paragraf pendukung & kartu contoh disembunyikan), kotak tempel tetap di atas lipatan.
4. `--shadow-float` dipetakan ke utilitas lewat alias `--elevation-float` (menghindari referensi melingkar), dan `PasteBox` menerima prop `label`.
**Verifikasi (Playwright):** 1280×900: panel 0,4000 lebar, `bg-navy` `rgb(16,42,86)`, judul 40 px, kartu `rotate: 2deg` + `box-shadow` ada, tanpa overflow; kotak tempel bawah 434 px, tinggi 160 px; tombol disabled saat kosong → enabled setelah teks → "Membaca…" → toast `role=status`. 360×800: `scrollWidth` 360/360 (tanpa overflow), header 268 px, kartu contoh tersembunyi, kotak tempel di 547 px (di atas lipatan).

### 2.5 Tinjauan desain (Devi)
Checklist `06` §14 dijalankan dengan axe-core Playwright (tag `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) pada `/`, `/masuk`, `/beranda`, `/mulai`, `/dev/ui`, ditambah pengukuran otomatis teks <12 px dan target interaktif <44 px di Beranda, serta audit manual butir checklist.
1. **Temuan awal:** teks mono 11 px di kartu contoh (di bawah batas 12 px) dan dua target 36 px (tautan logo Beranda dan avatar header `(app)`; tautan logo `/mulai` juga 36 px).
2. **Perbaikan:** teks kartu contoh → `text-xs` (12 px); tautan logo (Beranda, `/mulai`, header `(app)`) diberi `min-h-11`; avatar header `size-9` → `size-11`. Tidak ada perubahan warna/token.
3. **Hasil akhir:** axe 0 pelanggaran di lima rute; Beranda tanpa teks <12 px dan tanpa target <44 px. Token-only dijaga `check:tokens`; status selalu ikon+teks; satu aksi utama per layar ("Baca lowongan"); mobile diuji 360 px; tidak ada gradien/emoji/blob/glassmorphism (larangan §2); salinan Indonesia sapaan "kamu".
**Selesai Fase 2 bila:** `/dev/ui` menampilkan semua komponen, axe tanpa pelanggaran kritis, Beranda statis lulus tinjauan.

---
## FASE 3 — Engine ekstraksi, Jalur A (4–5 hari)
**Baca:** `03` §3, `05` §2, `prompts/extract_lowongan.md`, `schema/extraction.schema.json`.

### 3.1 Model dan serialisasi
Sudah dibangun di 0.4 (`packages/ai/src/internsync_ai/models.py`): `JobRequirements` 17 bidang berurutan sesuai skema, `Field[T]` generik (value/status/confidence/evidence), `Evidence`, `empty_requirements()`. Di 3.1 ditambahkan penguatan: validator `Evidence` menolak kutipan kosong dan offset terbalik (`end <= start`), `default_factory` terbukti tidak berbagi objek antar instance, dan uji round-trip JSON (`model_dump_json` → `model_validate_json`) yang tetap lolos `extraction.schema.json`.
**Verifikasi:** `cd packages/ai && uv run pytest -q` → 9 passed; `ruff`/`mypy` bersih; `list(model_dump())` sama dengan urutan 17 properti skema.

### 3.2 Normalizer (tes lebih dulu)
`packages/ai/src/internsync_ai/normalize/`:
1. `semester.py` — `parse_min_semester()` mengembalikan `Field` dengan kutipan+offset asli: pola `minimal/min./min` + `semester/sem`, `ke atas/keatas/+`, rentang (`5-7`, `5–7` → 5, confidence 0,9), angka Romawi (`V`–`XIV`), `tingkat/semester akhir` → `"akhir"`, `semester 5` polos (confidence 0,7), dan negasi `tanpa batas semester` → `tidak_disebutkan`; nilai di luar 1–14 tidak ditebak.
2. `ipk.py` — `parse_min_gpa()` menerima koma/titik, `≥/>=/>/di atas`, `IPK 3` (bulat), `3,5 dari 4`, `3,00/4,00`; IPK pertama dipakai bila ada dua; skala selain 4 atau nilai >4 → `ambigu` (confidence 0,5); `tanpa batas IPK`/`tidak dipersyaratkan` → `tidak_disebutkan`.
3. `dates.py` — `dateparser` (`languages=["id","en"]`, `DATE_ORDER=DMY`, `PREFER_DATES_FROM=future`, `RELATIVE_BASE` dari `today`), tanggal numerik 2 digit ditangani manual (`20/11/26` → 2026-11-20, bukan 2126), tanggal tanpa tahun digeser ke depan + `ambiguous=True`, tanggal mustahil (`31 Februari`) → `None`.
4. `duration.py` — `bulan/months`, `minggu/weeks`, `hari/days`, `tahun/years`, `semester` (≈6 bulan, ambigu), rentang (`3-6 bulan`, `3 bulan - 6 bulan`, `3–6 bulan`) memakai batas bawah + `ambiguous=True`; hasil dibulatkan 1 desimal.
5. `documents.py` — 8 enum dengan peta alias (mis. `curriculum vitae`→`cv`, `transcript of records`/`KHS`/`transkrip akademik`→`transkrip`); `extract_documents()` memindai batas kata, mempertahankan urutan kemunculan, dedupe; `surat lamaran`/`cover letter` **tidak** dipetakan (tidak menebak).
6. `majors.py`/`skills.py` — memuat `schema/skills_taxonomy.yaml` lewat `internsync_ai/taxonomy.py` (bisa dioverride `INTERNSYNC_SCHEMA_DIR`), alias persis lalu fuzzy (`token_set_ratio` ≥88 jurusan, ≥90 keterampilan), `extract_majors/skills()` memakai batas kata dan urutan kemunculan.
**Verifikasi:** `cd packages/ai && uv run pytest -q` → 121 passed (112 kasus normalizer/taksonomi baru); `ruff` & `mypy` bersih.

### 3.3 Tier 1 aturan
`packages/ai/src/internsync_ai/tier1_rules/rules.py`:
1. `tier1_requirements(text, *, today=None) -> JobRequirements` dan `tier1(...) -> dict[str, Field]` (selalu 17 kunci; bidang tanpa bukti `tidak_disebutkan`). Offsets bukti menunjuk teks asli (bukan teks normalisasi), dan `today` membuat tanggal deterministik saat diuji.
2. Bidang berlabel: `Posisi/Jabatan/Lowongan`, `Perusahaan/Nama Perusahaan`, `Lokasi/Penempatan`, `Bidang/Departemen/Divisi` (fallback nama badan hukum `PT/CV` dengan kata berhuruf besar), `Batas akhir/Deadline/Tenggat/Ditutup`, `Mulai/Start/Awal magang`.
3. Normalizer terhubung: semester, IPK, tanggal (status `ambigu` bila tahun tidak ada), durasi (termasuk rentang, status `ambigu`), jurusan (baris berisi `jurusan/prodi`), dokumen (baris berisi `dokumen/lampirkan/berkas/kirim/persyaratan`), keterampilan wajib vs diutamakan (`diutamakan/nilai plus/preferred` dipisah; baris lain dengan `menguasai/mahir/kemampuan/skill` jadi wajib), mode kerja (`hybrid` > `remote/wfh/daring` > `onsite/wfo`), tipe program (`wajib_kuliah`/`program_resmi`/`mandiri`), kontak (email/telepon).
4. Tidak ditebak di Tier 1: `benefits`, posisi tanpa label, dan perusahaan tanpa label/PT-CV; bidang itu diserahkan ke Tier 3.
**Verifikasi:** 15 fixture di `tests/fixtures/tier1_postings.py` (PR, social media, data, finance, desain, konten, HR, event, marketing, IT, tutor, admin, UI/UX, bisnis, lowongan kosong) + tes invarian: setiap kutipan bukti harus sama dengan `text[start:end]`; total `pytest` 155 passed (34 tes Tier 1), `ruff`/`mypy` bersih.

### 3.4 Pra-pemrosesan
`packages/ai/src/internsync_ai/preprocess/`:
1. `clean.py` — NFKC, CRLF→LF, hapus zero-width & NBSP, strip HTML sadar-blok (`<p>/<li>/<br>` jadi baris baru, tag inline tidak memecah kalimat), spasi dirapatkan, maksimal satu baris kosong; teks dengan simbol `<`/`>` biasa tidak dianggap HTML.
2. `language.py` — `detect_language()` memakai lingua (Indonesia + Inggris): deteksi per kalimat (≥4 kata) untuk menandai `mixed`, lalu fallback skor keyakinan; <3 kata → `unknown`.
3. `segment.py` — `segment(text, max_tokens=1500, overlap=150)` memotong per kata dengan tumpang tindih 150 kata; menolak `max_tokens<=0` atau `overlap>=max_tokens`.
4. `pii.py` — `redact_pii()` mengganti NIM berlabel (`NIM: 2023123456`), email, telepon `+62/62/08`, dan NIK 16 digit dengan `[NIM]/[EMAIL]/[TELEPON]/[NIK]`; angka biasa (semester 5, IPK 3,25, tahun 2026) tidak disentuh; idempoten.
5. `hash.py` — `text_hash()` = SHA-256 dari teks yang sudah dibersihkan + casefold + spasi dirapatkan, sehingga perbedaan spasi/huruf/HTML tidak mengubah kunci cache.
**Verifikasi:** 32 tes baru (`test_clean`, `test_language`, `test_segment`, `test_pii`, `test_hash`); total `pytest` paket ai 187 passed; `ruff` & `mypy` bersih.

### 3.5 Pengambil tautan aman
`packages/ai/src/internsync_ai/preprocess/fetch_url.py` memakai `httpx` (`follow_redirects=False`, ADR 0007) dan `trafilatura`:
1. Skema hanya `http/https`, kredensial di URL ditolak; IP literal diperiksa langsung, hostname di-resolve dan **setiap** alamat harus `is_global` (privat, loopback, link-local, reserved, multicast, unspecified ditolak) — divalidasi ulang pada **setiap** hop redirect.
2. Redirect ditangani manual: maksimum 3, `Location` relatif di-resolve; melebihi batas → gagal. Streaming dibatasi 2 MB dan total waktu 10 dtk.
3. Ekstraksi `trafilatura.extract(favor_precision=True)`; teks < 200 karakter, kosong, atau mengandung penanda login (`sign in/login/masuk/captcha/password` di 300 karakter awal) → gagal.
4. Semua kegagalan memakai `code="link_unreadable"` (docs/05) dengan `reason` internal: `invalid_url`, `blocked_address`, `dns_error`, `too_many_redirects`, `too_large`, `timeout`, `http_error`, `network_error`, `empty`, `too_short`, `login_page`.
5. Catatan keamanan: validasi dilakukan pada resolusi DNS, bukan pengikatan soket (TOCTOU); DNS produksi harus terkendali — dicatat di ADR 0007.
**Verifikasi:** 17 tes (`tests/test_fetch_url.py`) memakai `httpx.MockTransport`: tolak `127.0.0.1`/`10.0.0.5`/`169.254.169.254`/`::1` tanpa request, hostname yang resolve ke IP privat, redirect ke IP privat (hanya 1 request), batas redirect, dokumen >2 MB, timeout, 404, DNS gagal, halaman login, dan ekstraksi artikel sukses; total `pytest` paket ai 204 passed; `ruff`/`mypy` bersih.

### 3.6 LLMClient
`packages/ai/src/internsync_ai/llm/`:
1. `types.py` — `LLMClient` Protocol (`extract(schema, prompt_vars, model)` dan `chat(messages, model)`), `LLMResult(text, model, input_tokens, output_tokens)`.
2. `openai_compatible.py` — `OpenAICompatibleClient` untuk penyedia bergaya OpenAI (`/chat/completions`): `temperature=0`, model dari konfigurasi (tidak di-hardcode), `response_format=json_object` untuk ekstraksi, timeout 20 dtk, streaming SSE (`stream_chat`). Retry hanya untuk `TransportError/Timeout` dan status 429/5xx via **tenacity** (ADR 0008), maks 3 percobaan; 4xx lain langsung `LLMResponseError`, kegagalan akhir `LLMUnavailable`.
3. `fake.py` — `FakeLLMClient` (antrean respons + rekaman panggilan) untuk tes pipeline.
4. `pricing.py` + `usage.py` — `Price` (USD/1 jt token), `cost_usd`, `UsageService` dengan `UsageStore` (API mengisi tabel `llm_usage`), `ensure_budget()` → `BudgetExhausted`, `remaining_usd()`, `UnknownModelPrice` bila model tak punya harga.
5. Konfigurasi env: `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_EXTRACT`, `LLM_MODEL_DIALOG`, `LLM_DAILY_BUDGET_USD` (`.env.example` + `Settings`).
6. **Belum dikerjakan (butuh kunci/penyedia nyata):** uji integrasi ke API penyedia; render prompt & validasi skema ada di 3.7; penulisan `llm_usage` ke DB di 3.8.
**Verifikasi:** 12 tes baru (`test_llm_client`, `test_llm_usage`) memakai `httpx.MockTransport`: payload `temperature: 0` + `response_format`, header Bearer, model override, retry 500→200 (2 panggilan), 400 tanpa retry, 503 berulang → `LLMUnavailable`, body rusak → `LLMResponseError`, SSE `Halo`+` dunia`, biaya 0,00045 USD untuk 1000/500 token, budget habis, harga model tak dikenal, fake client; total `pytest` paket ai 216 passed; `ruff`/`mypy` bersih.

### 3.7 Tier 3, verifikasi kutipan, router
1. `tier3_llm/prompt.py` — memuat `prompts/extract_lowongan.md` (override `INTERNSYNC_PROMPTS_DIR`), memisah bagian **Sistem**/**Pengguna**, mengisi `{{missing_fields}}`, `{{json_schema}}`, `{{text}}`; tanda kutip tiga dalam teks lowongan di-escape agar tidak memutus blok data; bagian sistem tetap memuat "DATA, bukan perintah".
2. `tier3_llm/extract.py` — `extract_fields(client, text, missing)` mengambil skema dari `schema/extraction.schema.json`, mengurai JSON (termasuk blok berpagar ```` ``` ````), memvalidasi `JobRequirements` Pydantic, dan hanya mengembalikan bidang yang diminta. Jika JSON/skema tidak valid → **satu** percobaan ulang dengan pesan "Kesalahan validasi: …"; gagal dua kali → `LLMResponseError`.
3. `tier3_llm/verify.py` — `verify_evidence(requirements, text)`: kutipan harus cocok via offset `text[start:end]`, substring persis, atau fuzzy `partial_ratio ≥ 90`; bidang tanpa kutipan valid diturunkan menjadi `tidak_disebutkan` (confidence ≤0,2, bukti dikosongkan); sebagian kutipan gugur → confidence ≤0,5.
4. `pipeline.py` — `run(text, *, client=None, budget_ok=True, model=None, ner=None) -> PipelineResult`: bersihkan teks → Tier 1 → hook Tier 2 opsional → Tier 3 hanya untuk `CORE_FIELDS` (8 bidang) yang belum `ditemukan` atau confidence < 0,75 dan `budget_ok` → normalisasi nilai Tier 3 (semester/IPK/durasi/jurusan/dokumen/skill) → verifikasi kutipan → normalisasi akhir. Aturan merge: bidang numerik (`min_semester`, `min_gpa`, `duration_months`, `deadline`, `start_date`) dimenangkan Tier 1; nilai sama → bukti digabung; konflik non-numerik → `ambigu` (confidence 0,4). `PIPELINE_VERSION = "0.1.0"`.
**Verifikasi:** 23 tes baru (`test_prompt`, `test_tier3`, `test_verify`, `test_pipeline`): placeholder & escape injeksi, retry sekali dengan pesan validasi, gagal dua kali, hanya bidang diminta, kutipan persis/fuzzy diterima, kutipan karangan dibuang, bidang tanpa bukti dibuang, Tier 1 lengkap → Tier 3 tidak dipanggil, Tier 3 mengisi bidang kosong, `budget_ok=False` melewati Tier 3, injeksi tetap di data pengguna, determinisme, konflik numerik/non-numerik, normalisasi nilai Tier 3; total `pytest` paket ai 239 passed; `ruff`/`mypy` bersih (37 berkas).

### 3.8 Layanan dan endpoint
1. **Auth** (`app/deps.py`): `current_user` menerima tiket tamu (HS256 `aud=guest-extraction`) atau JWT Supabase (JWKS ES256/RS256 lebih dulu, `SUPABASE_JWT_SECRET` HS256 sebagai cadangan); tanpa kredensial auth → 503 `internal_error` (gagal tertutup). `Principal(kind, user_id, email, claims)`.
2. **Guest** (`app/guest_ticket.py`): tiket stateless 60 menit (`jti`, payload `result`+`pipeline_version`+`status`); penghitung slot 5/jam/IP di memori + header `x-guest-remaining`; tamu tidak pernah menulis baris DB.
3. **`ExtractionService`** (`app/extraction_service.py`): validasi teks (kosong → 422, >30.000 → 422, `doc_kind` selain lowongan → 422), `hash.text_hash`, cache `text_hash` **hanya milik pengguna yang sama** (status `confirmed`/`needs_review`), gate anggaran (`ai_gate.decide_gate`: `BudgetExhausted` → Tier 1–2 tanpa LLM), pipeline AI, `usage_service` mencatat tiap panggilan ke `llm_usage`, insert `extractions` (`status=needs_review`, `cost_usd`, `latency_ms`), `fetch()` ter-scope pemilik.
4. **Router** (`app/routers/extractions.py`): `POST /v1/extractions` (pengguna → `{id,status,pipeline_version,cost_usd,latency_ms,result}`; tamu → `{ticket,...,guest_remaining}`; gambar belum aktif → 422), `GET /v1/extractions/{id}` (`eligibility_allowed` hanya bila `confirmed`; tamu 403; bukan milik → 404). Semua kode galat `problem+json` sesuai `05` §1; galat AI dipetakan `llm_unavailable` 502 / `budget_exhausted` 503.
5. **Rate limit** (`app/ratelimit.py`): `slowapi` dengan `RATE_LIMIT_STORAGE_URI` (default memori; Redis untuk multi-worker, ADR 0009); limiter proses-tunggal dipakai bersama oleh `app.state.limiter` dan dekorator `@limiter.limit("30/hour")` pada `POST` (kunci `user:<id>` atau `ip:<ip>`); tamu tetap kena batas ketat 5/jam lewat penghitung slot; kelebihan → 429 `rate_limited`.
6. **Wiring** (`app/main.py` lifespan): `SupabaseAdmin`, `UsageService(SupabaseUsageStore)`, `OpenAICompatibleClient` hanya bila `LLM_API_KEY` + `LLM_MODEL_EXTRACT` terisi (selain itu `None` → Tier 1–2), `GuestTickets` hanya bila `GUEST_TICKET_SECRET` terisi; `/readyz` melaporkan `ok|degraded`. `UsageStore`/`UsageService` di paket AI kini **async** (`await ensure_budget/record/remaining_usd`) agar store Supabase bisa dipakai; `internsync_ai` mendapat `py.typed`.
**Verifikasi:** 42 tes API lulus terhadap Supabase lokal nyata (33 unit + 3 RLS + 6 alur ekstraksi: simpan+baca, cache milik sendiri, pengguna lain 404, tamu tanpa baris DB, `llm_usage` tercatat); tanpa env Supabase: 33 passed, 9 skipped; `ruff`/`mypy` bersih (API 23 berkas, AI 37 berkas); `pytest` AI 240 passed; job CI `rls` mengekspor `SUPABASE_JWT_SECRET` agar tes alur ikut jalan. Batas laju diuji: pengguna 30/jam (slowapi; panggilan ke-31 → 429) dan tamu 5/jam/IP (penghitung slot; panggilan ke-6 → 429), keduanya `rate_limited` + `request_id`.

### 3.9 Endpoint konfirmasi
1. `POST /v1/extractions/{id}/confirm` (`confirm_service.ConfirmService.confirm_user`) dan `POST /v1/extractions/confirm` (tamu: `ConfirmService.confirm_guest`, wajib Bearer pengguna, tiket tamu → 401).
2. `apply_corrections(result, corrections)`: validasi `JobRequirements`; bidang tak dikenal / tipe salah / `deadline`/`start_date` bukan `YYYY-MM-DD` → `422 validation_error`; bidang yang dikoreksi menjadi `ditemukan` (atau `tidak_disebutkan` bila `new_value: null`), confidence 1.0, bukti lama dikosongkan; jejak `{field, old_value, new_value}` dicatat ke `extraction_corrections`.
3. `source_text` opsional: disimpan ke `postings.source_text` hanya bila consent `store_posting_text` terakhir `true` dan `text_hash` cocok; tanpa consent → null; tidak cocok → 422.
4. Transaksi Postgres `public.confirm_extraction(...)` (migrasi `20261217120000`): tamu → insert `extractions` `confirmed` (user_id NOT NULL, biaya 0), pengguna → update status/result (`already_confirmed` → 409, bukan milik → 404), insert `extraction_corrections`, insert `postings` (`title`, `company`, `job_type`, `requirements`, `deadline`, `source_text`); hanya `service_role` yang boleh mengeksekusi (revoke dari `public/anon/authenticated`).
5. Tiket tamu kini memuat `text_hash`, `source_type`, `doc_kind`; tiket lama tanpa `text_hash` → 422 agar tidak menulis baris tanpa hash.
**Verifikasi:** `tests/test_confirm.py` (22 tes unit: koreksi tervalidasi, bukti dikosongkan, koreksi `null` → `tidak_disebutkan`, tipe/enum/tanggal salah → 422, RPC dipanggil dengan hasil terkoreksi, 404/409, consent `source_text` benar/tolak, tiket rusak/kedaluwarsa → 401, router menolak tamu 401) + 13 tes integrasi alur (`test_extractions_flow.py`: posting+corrections+status+`eligibility_allowed`, konfirmasi ganda 409, ekstraksi pengguna lain 404, `source_text` hanya dengan consent lalu dicabut, teks tak cocok 422, konfirmasi tamu membuat baris `confirmed` + posting + koreksi, tamu tanpa akun 401). Total 71 tes API lulus terhadap Supabase lokal; tanpa env: 55 passed, 16 skipped; `ruff`/`mypy` bersih (25 berkas).

### 3.10 Frontend: tempel, baca, lembar bedah (Mahardika)
1. **Kontrak**: `lib/api/openapi.json` diekspor dari `app.openapi()` dan `lib/api/schema.d.ts` dibangkitkan `openapi-typescript` (script `gen:api`, target `make api-types`). `lib/api/client.ts` membungkus `fetch` (Bearer opsional, `problem+json` → `ApiProblem`), `lib/api/problem.ts` memetakan kode ke teks Indonesia dan menandai `llm_unavailable`/`budget_exhausted` untuk formulir manual.
2. **S0** (`app/_components/s0-workbench.tsx`): `useMutation` → `POST /v1/extractions`; status "Membaca…" dengan `aria-live`; tamu **tanpa** header Authorization diterima API (`optional_current_user`) dan hasilnya disimpan di `sessionStorage` (`lib/extraction/session-store.ts`) lalu diarahkan ke `/hasil/tamu`; pengguna masuk diarahkan ke `/hasil/[id]` (teks sesi disimpan per id untuk sorotan).
3. **`/hasil/[id]`** (pembungkus server `connection()` + `hasil-client.tsx`) dan **`/hasil/tamu`**: grid 55/45, kartu bidang dengan chip status, `EvidenceText` menyorot kutipan (id = nama bidang, hover/fokus saling menyorot), edit di tempat (daftar dipisah koma, angka, tanggal `YYYY-MM-DD`), penanda "Diubah", tombol lengket "Konfirmasi hasil"; tamu melihat "Masuk untuk menyimpan". Mobile: tab **Syarat | Teks**.
4. **Konfirmasi**: pengguna → `POST /v1/extractions/{id}/confirm`; tamu setelah masuk → `POST /v1/extractions/confirm` dengan tiket dari `sessionStorage`. Sukses → `/papan`.
5. **Keadaan galat**: `link_unreadable` menyarankan tempel teks; `llm_unavailable`/`budget_exhausted` menawarkan isi manual; `rate_limited`/`unauthorized` memakai teks pendek; hasil kosong/kedaluwarsa tamu → ajakan ke beranda.
**Verifikasi:** `pnpm test` 46 tes (klien API: header Bearer/tanpa Bearer, `ApiProblem`, salinan kode; helper bidang: 17 label, parsing daftar/angka, koreksi hanya yang berubah, highlight offset/fallback); `lint`, `typecheck`, `check:tokens`, `build` bersih. Playwright E2E (API lokal Tier 1, tanpa penyedia): tempel contoh lowongan → `/hasil/tamu` dalam < 10 dtk, heading "PR Intern", 17 kartu, kutipan "20 November 2026", tiket di `sessionStorage`, edit Posisi → "1 koreksi", CTA masuk tampil, axe WCAG 2A/AA **0 pelanggaran**, mobile 390 px tab Syarat/Teks tanpa overflow, tanpa error JS. **Deviasi:** MSW tidak dipakai (E2E memakai API lokal nyata); jalur konfirmasi pengguna di UI diverifikasi lewat tes integrasi API, bukan browser (belum ada E2E login).
**Selesai Fase 3 bila:** menempel contoh lowongan menghasilkan lembar bedah yang benar dalam ≤ 10 dtk, dapat dikoreksi dan dikonfirmasi.

---
## FASE 4 — Kelayakan (3 hari)
**Baca:** `03` §4–5, `01` F3, `06` S3.

### 4.1 Pemuat taksonomi dan alias
`skills/taxonomy.py` memuat `schema/skills_taxonomy.yaml` lewat `taxonomy.load_taxonomy()`; `canonical_skill(text, threshold=90)` (kunci/alias persis → `rapidfuzz` `token_set_ratio` ≥ 90), `canonical_skills(values)` (dedupe, urutan pertama), `canonical_major(text, threshold=88)`, `major_group`, `same_group(a,b)`; alias ganda di YAML → `ValueError`; `Match(key, via, score)` membedakan `exact`/`alias`/`fuzzy` untuk skor kelayakan nanti. Tidak ada impor LLM/IO setelah taksonomi dimuat.
**Verifikasi:** 13 tes baru (`test_skills_taxonomy.py`): kunci persis, alias (`Ms Excel`, `hubungan media`), folding huruf/spasi/tanda baca, typo `microsft excel`, unknown → `None`, kategori (`excel`→tools, `media relations`→pr), dedupe daftar, jurusan (`Sistem Informasi`→`teknik informatika`, `DKV`→`desain komunikasi visual`), fuzzy `teknik informtika`, `same_group` (teknologi/ekonomi vs lintas rumpun/unknown), alias jurusan lain; total paket AI 253 passed; ruff/mypy bersih (38 berkas).

### 4.2 Mesin hard checks (tes lebih dulu)
`eligibility/types.py`: `Profile(semester, semester_akhir=8, final_year, gpa, program_name, documents_owned, skills, interests)` (tanpa nama/kampus) dan `CriterionResult(criterion, status, reason_code, requirement, profile_value, action_code, kind)`.
`eligibility/hard.py` (murni, tanpa I/O/LLM):
- `check_semester`: angka → `semester ≥ n`; `"akhir"` → `final_year` atau `semester ≥ semester_akhir`; profil kosong → `unknown/profile_missing` (`complete_profile`); gagal → `semester_low` (`wait_semester`).
- `check_major`: kunci/alias/rumpun via `skills.taxonomy`; dua jurusan diterima → lolos bila salah satu cocok; teks tak dikenal dibandingkan apa adanya; gagal → `major_mismatch` (`choose_other_posting`).
- `check_gpa`: `gpa ≥ n`; nilai syarat di luar 0–4 → `unknown/gpa_scale_unknown`; gagal → `gpa_low` (`consider_other_posting`).
- `check_documents`: satu hasil per dokumen (`document:<tipe>`), alias `KHS`/`CV` dinormalkan; `documents_owned=None` → `unknown/profile_missing`, `()` → gagal; aksi `make_cv`, `make_portfolio`, `request_transcript`, dst.
- Syarat `tidak_disebutkan`/kosong → `unknown/requirement_not_stated` (tidak pernah menebak lolos). `not_applicable` disiapkan untuk kriteria soft tanpa bobot (4.3).
**Verifikasi:** 30 tes (`test_eligibility_hard.py`): semester angka lulus/gagal/kosong, `akhir` via `final_year`/semester akhir/gagal/sebelum akhir, `final_year` memenuhi syarat angka; jurusan alias, rumpun (Manajemen–Akuntansi), dua jurusan, campuran, teks asing, profil kosong; IPK lulus/gagal/skala tak valid; dokumen semua/punya sebagian/`()`/`None`/alias KHS/dedupe/aksi generik; urutan `hard_checks`; tes sumber: modul eligibility tidak menyebut LLM/OpenAI; total paket AI 283 passed; ruff/mypy bersih (40 berkas).

### 4.3 Overall dan soft score
`schema/weights.yaml` (baru): `required_skill: 0.5`, `preferred_skill: 0.2`, `interest: 0.2`, `embedding.enabled: false`, `threshold: 0.82`, `model: intfloat/multilingual-e5-small`; dimuat `eligibility/weights.py` (`Weights`, `load_weights`, validasi bobot ≥ 0 & ambang 0–1).
`eligibility/engine.py`:
- `evaluate(profile, req, weights=None, *, embed_fn=None)` → `EligibilityResult(overall, skill_score, criteria, skill_breakdown, engine_version="e1")`.
- Overall: ada `fail` → `belum_layak`; tanpa `fail` tapi ada `unknown` → `perlu_verifikasi`; selain itu `layak` (`not_applicable` diabaikan).
- Soft: wajib 0.5, diutamakan 0.2 (dilewati bila duplikat wajib), minat bidang 0.2; cocok persis/alias → 1.0 (`via=exact|alias`), embedding cosine ≥ ambang → 0.5 (`via=embedding`), lainnya 0.0; `skor = Σ w·m / Σ w` dibulatkan 4 desimal; tanpa item → 0.0. Embedding hanya aktif bila `weights.embedding.enabled` atau env `USE_EMBEDDINGS=1` **dan** `embed_fn` diberikan; vektor di-cache per istilah (fold).
- `overall_from`, `skill_breakdown`, `skill_score` diekspor terpisah.
**Verifikasi:** 20 tes (`test_eligibility_engine.py`): bobot default & validasi; aturan overall (termasuk `not_applicable`); skill exact/alias/0; skor berbobot 0.7778; duplikat wajib-diutamakan; minat via alias jurusan (`Public Relations`↔`Ilmu Komunikasi`); minat salah → 0; `field_area` kosong → tanpa item; embedding mati (fungsi tidak dipanggil), embedding 0.5 + cache 2 panggilan untuk 2 istilah unik (`SQL`/`sql`), di bawah ambang → 0, env `USE_EMBEDDINGS=1`; gabungan hard+soft `layak`; profil kosong → `perlu_verifikasi`; `fail` mengalahkan `unknown`; determinisme dua panggilan identik; tes sumber tanpa impor LLM. Total paket AI 303 passed; ruff/mypy bersih (42 berkas).

### 4.4 Teks penjelasan
`copy/eligibility.json` (sumber tunggal, versi 1): `overall` (3), `criteria` (4), `documents` (8), `reasons` (11), `actions` (13), `via` (5); templat memakai `{p}` (nilai profil) dan `{r}` (kutipan syarat).
- Paket AI: `eligibility/copy.py` — `reason_text`, `action_text`, `overall_text`, `via_text`, `criterion_label` (`document:portofolio` → "Portofolio"), `explain(CriterionResult)` → `{criterion, reason, action}`, `known_codes()`; override direktori via `INTERNSYNC_COPY_DIR`.
- Web: `lib/copy/eligibility.ts` membaca salinan **ter-generate** `eligibility.data.json` (dibuat `pnpm --filter web sync:copy` → `scripts/sync-copy.mjs`); tes Vitest membandingkan salinan itu dengan `copy/eligibility.json` agar tidak menyimpang.
**Verifikasi:** 12 tes AI (`test_eligibility_copy.py`): semua kode yang bisa dipancarkan engine ada di JSON (termasuk semua aksi dokumen), tidak ada templat kosong, format `{p}`/`{r}` (dan "—" saat kosong), kode tak dikenal → string kosong/None, label kriteria & dokumen, `explain` untuk `doc_missing`/`make_portfolio`, hasil `evaluate` semua punya salinan, file copy rusak → `ValueError`; 2 tes API (`test_eligibility_copy.py`) memakai copy yang sama; 4 tes web (sinkronisasi + format). Total AI 315, API 59 (16 skipped), web 50.

### 4.5 Layanan dan endpoint
`EligibilityService.run(posting_id, user)`: baca profil dan posting (service role, cek kepemilikan), jalankan engine, simpan `eligibility_runs` dengan `profile_snapshot`; `POST /v1/postings/{id}/eligibility`.
- `eligibility_service.py`: `profile_from_row` (tanpa nama/kampus; `gpa` string→float; `documents_owned` `null`→`None`, `[]`→`()`), `profile_snapshot`, `result_payload`; respons `EligibilityRunOut` = `run_id`, `posting_id` + field docs/05 §3.
- Router `postings.py`: tamu → 401, lowongan bukan milik → 404, `requirements` rusak → 422, admin kosong → 503; tiap panggilan menambah baris `eligibility_runs`.
**Verifikasi:** 15 tes unit/router (`test_eligibility_api.py`) + 5 tes integrasi (`test_eligibility_flow.py`: profil lengkap → `layak` skor 1.0 + baris `eligibility_runs` tanpa field pribadi; dua panggilan → dua baris; tanpa profil → `perlu_verifikasi`/`profile_missing`/`complete_profile`; lowongan pengguna lain → 404; tiket tamu → 401). Suite API dengan Supabase lokal: 95 passed; tanpa env: 74 passed, 21 skipped. OpenAPI + `lib/api/schema.d.ts` di-generate ulang.

### 4.6 Frontend S3
`EligibilityBanner`, ledger `CriterionRow`, akordeon "Bagaimana ini dihitung?" (tampilkan aturan dan bobot dari respons), CTA ke peta. Bila profil kosong: arahkan ke `/mulai` dengan pesan.
- Rute `/kelayakan/[id]` (guard `requireUser`): `useQuery` memanggil `POST /v1/postings/{id}/eligibility` sekali per kunjungan (`staleTime: Infinity`), keadaan memuat/galat/kosong memakai `Skeleton`/`ErrorState`/`EmptyState`; `profile_missing` → ajakan "Isi profil" ke `/mulai`.
- `lib/eligibility/view.ts` menerjemahkan kode API → tampilan: ton per status (`pass` ok, `fail` danger, `unknown` warn, `not_applicable` neutral), label/alasan/aksi dari `copy/eligibility.json`, peta tautan aksi (`complete_profile` → `/mulai`, pilihan lowongan lain → `/`, sisanya → `/peta/[id]`), desimal koma, dan dokumen disembunyikan kode internalnya.
- `EligibilityLedger`: banner + "N dari M syarat terpenuhi" + `Progress` + lima baris `CriterionRow` + akordeon berisi daftar syarat yang dibaca dan tabel bobot/kecocokan keterampilan (skor, cara cocok, versi mesin) + CTA "Lihat peta persiapan".
- Salinan: `copy/eligibility.json` dapat bagian baru `overall_title` ("Kamu memenuhi syarat" / "Hampir memenuhi" / "Belum memenuhi"); `overall_title()` di paket AI + `overallTitle()` di web; tes keselarasan `sync:copy` tetap berlaku.
- Alur: setelah konfirmasi hasil (`/hasil/[id]` dan `/hasil/tamu`) pengguna diarahkan ke `/kelayakan/{posting_id}`. `/peta/[postingId]` dibuat sebagai rute bertarget dengan penjelasan sementara (isi penuh di 5.4), supaya CTA tidak 404.
- `(app)/layout.tsx`: `AppTabBar` dibungkus `Suspense` (`usePathname()` memblokir prerender).
**Verifikasi:** build memprerender `/kelayakan/[id]` dan `/peta/[postingId]` sebagai Partial Prerender. E2E Playwright (masuk lewat magic link Mailpit → `POST /v1/postings/{id}/eligibility` nyata → `/kelayakan/2222…2221`): banner "Belum memenuhi", "4 dari 5 syarat terpenuhi", lima baris dengan ton `ok/danger/ok/ok/ok`, alasan "Kamu semester 5, syaratnya minimal semester 5." dan "Jurusanmu Sistem Informasi tidak termasuk syarat Ilmu Komunikasi." + aksi "Cari lowongan yang menerima jurusanmu." (href `/`), akordeon memuat tabel `copywriting 0.50 100% Cocok persis` dan "Versi mesin e1", CTA `/peta/…`; pengunjung tanpa sesi diarahkan ke `/masuk?next=…`; axe WCAG 2A/AA **0 pelanggaran**; mobile 360 px `overflowX = 0`, CTA 44 px dengan jarak 79 px di atas tab bar. Tes web 63 (11 baru: helper tampilan + komponen empat keadaan).
**Verifikasi:** E2E alur tempel → konfirmasi → kelayakan; tes komponen untuk keempat status.
**Selesai Fase 4 bila:** hasil kelayakan benar untuk set kasus uji dan deterministik.

---
## FASE 5 — Peta persiapan, papan, dan pengingat (4 hari)
**Baca:** `01` F4–F5, `03` §6, `06` S4–S5, `schema/plan_templates.yaml`.

### 5.1 Pembangkit tugas (tes lebih dulu)
`plan/generator.py`: `generate(posting, eligibility, templates, guide_steps, user_tasks, today) -> list[Task]`.
1. Pilih templat: `common` + templat sesuai `job_type`.
2. Tambah tugas dari tiap kriteria `fail` lewat `gap_actions` (kunci `document:<tipe>`).
3. Tambah langkah dari panduan (`source='guide'`), `lead_time_days` bila ada, jika tidak tanpa tanggal.
4. `due_date = deadline − lead_time_days`; tugas tanpa tenggat posting → tanpa tanggal.
5. `urgent = due_date < today + urgent_within_days`.
6. Regenerasi idempoten: pertahankan tugas `source='user'` dan status `done`; kunci unik `(application_id, template_key)`.
**Verifikasi:** tes tenggat 20 Nov + lead 8 hari = 12 Nov; tidak ada duplikat saat regenerasi.
- Implementasi: `plan/types.py` (`PlanPosting`, `TemplateTask`, `GuideStep`, `PlanTask`), `plan/templates.py` (`load_templates` membaca `schema/plan_templates.yaml`; `for_job_type` = `common` + blok jalur), `plan/generator.py` (`generate`). Urutan akhir: tugas `user` lebih dulu, lalu `due_date` naik, tugas tanpa tanggal paling akhir; `sort_order` diisi ulang 0..n-1; `urgent` dihitung ulang tiap regenerasi.
- Kunci: templat/gap memakai `template_key` aslinya, langkah panduan memakai `guide:<key>`, tugas pengguna memakai `template_key` atau `user:<judul>`. Baris `done` yang masih relevan dipertahankan beserta statusnya; baris kembar dibuang.
**Verifikasi (nyata):** 16 tes `test_plan_generator.py` — tenggat 20 Nov + lead 8 (`document:cv`) = **12 Nov**; tanpa tenggat → semua `due_date=None`; urutan `common` 6/14/7/5/1 Nov; `wajib_kuliah` menambah 2 tugas, `mandiri` 1, `tidak_jelas` 0; gap hanya untuk `fail` yang punya pemetaan (`min_gpa` tidak); langkah panduan ber-tanggal dan tanpa tanggal; `urgent` (`< today+3`) benar untuk tenggat 4 Nov; tugas pengguna di posisi pertama; regenerasi dua kali → kunci dan urutan identik, `siapkan_cv` tetap `done`; gap yang sudah selesai tidak dibuat ulang; `guide:cv` tidak menduplikasi `document:cv`; tugas tanpa tanggal di akhir. Suite AI 332 passed; ruff + mypy bersih.

### 5.2 Ekstraksi panduan kampus (opsional pengguna)
1. `doc_kind='panduan'` pada `POST /v1/extractions` memakai `prompts/extract_panduan.md` dan `schema/guide.schema.json` (hanya Tier 3; verifikasi kutipan sama).
2. UI "Tempel panduan" (modal, `PasteBox`), tinjau langkah, pilih yang dipakai; penjelasan privasi: panduan tidak disimpan kecuali langkahnya.
3. Langkah terpilih menjadi tugas `source='guide'` dengan label "Dari panduan yang kamu tempel".
**Verifikasi:** tes dengan `FakeLLMClient`; langkah tanpa kutipan valid dibuang.
- **5.2a (selesai):** `internsync_ai/guide/` — `models.py` (`Guide`, `GuideStep`, `kind` 4 nilai, `lead_time_days ≥ 0`, maks 20 langkah), `prompt.py` (`prompts/extract_panduan.md` kini punya bagian **Pengguna** + `{{json_schema}}`/`{{text}}`, teks dianggap data, `"""` di-escape), `extract.py` (`extract_guide` → satu panggilan + satu ulang, `verify_steps` membuang langkah tanpa kutipan valid, menggabung judul kembar, menormalkan `documents`, membatasi 20). API: `normalize_source_text` menerima `panduan`; `ExtractionService` merutekan `panduan` ke Tier 3 saja, menyimpan `doc_kind`/`pipeline_version='0.1.0-guide'`, dan mengembalikan `502 llm_unavailable` bila LLM tidak tersedia; cache ekstraksi kini difilter `doc_kind`.
- **5.2b (menyusul di 5.4):** modal tempel panduan + pilih langkah + label "Dari panduan yang kamu tempel" — menunggu rute `/peta/[postingId]` dan `PlanService` (5.3) yang menyimpan tugas.
**Verifikasi (nyata):** 14 tes AI (`test_guide_extraction.py`): skema `Guide`, prompt memperlakukan teks sebagai data + escape `"""`, kutipan karangan dibuang, langkah tanpa kutipan dibuang, dokumen dinormalkan (`CV`/`cv` → `cv`, `Surat Pengantar` → `surat_pengantar`) dan judul kembar digabung, batas 20 langkah, judul kosong dibuang, ekstraksi 2 langkah dengan `lead_time_days=14`, retry sekali lalu sukses (pesan "Kesalahan validasi" dikirim), gagal setelah 2 percobaan → `LLMResponseError`, langkah fabrikasi ditolak, `kind` tak dikenal → retry, `lead_time_days` negatif → retry, `title: null` diterima. 6 tes API (`test_guide_service.py`): panduan disimpan dengan `doc_kind='panduan'` + `0.1.0-guide`, cache ber-`doc_kind`, tanpa LLM → `502 llm_unavailable`, langkah fabrikasi → galat 5xx, ekstraksi lowongan tetap jalan. Suite AI 346, API 80 (21 skipped); ruff + mypy bersih.

### 5.3 Layanan dan endpoint rencana
`PlanService.build(posting_id, job_type, guide_extraction_id, regenerate)`: pastikan `applications` ada (status `preparing`), isi `deadline` dari posting, simpan `tasks`, kembalikan daftar. `POST /v1/postings/{id}/plan`.
- Implementasi: `app/plan_service.py` (`PlanService.build`, `eligibility_from_run`, `task_row`/`planned_task`, `_persist`) + `app/routers/plan.py` + `app/schemas/plan.py` (`PlanRequest`, `TaskOut`, `PlanOut`); `SupabaseAdmin` dapat `upsert`/`update`/`delete`. Migrasi `20261220094500_tasks_unique_template_key.sql` (indeks unik penuh `(application_id, template_key)`; partial index ditolak sebagai arbiter `ON CONFLICT`).
- Kelayakan: `eligibility_runs` terbaru dipakai; bila belum ada, `evaluate(profile, requirements)` dijalankan tanpa menulis run. `job_type` dari request hanya untuk generasi (default `postings.job_type`). `regenerate=false` + sudah ada tugas → daftar tersimpan dikembalikan tanpa menyentuh DB.
- Persistensi: baris `source='user'` dan `status='done'` tidak disentuh; baris lain yang kuncinya hilang dihapus (`source != user`, `status != done`, `template_key` NULL dipertahankan); sisanya di-`upsert` pada `(application_id, template_key)`. Respons mengurutkan ulang (tugas pengguna dulu, lalu `due_date` naik, tanpa tanggal di akhir) dan menghitung `urgent` saat respons.
**Verifikasi:** 19 tes unit/router (`test_plan_service.py`) + 5 tes integrasi (`test_plan_flow.py`). Suite API dengan Supabase lokal: **125 passed** (114 dtk); tanpa env: 99 passed, 21 skipped. OpenAPI + `lib/api/schema.d.ts` di-generate ulang; web typecheck/lint/test tetap hijau. Contoh nyata (integrasi): posting PR Intern + profil Ilmu Komunikasi/semester 6/IPK 3.5/`documents_owned=['cv']` → tugas `cek_syarat`…`kirim_lamaran` + gap `document:portofolio`, `deadline` terisi, panggilan kedua mengembalikan `id` yang sama, `regenerate=true` tidak menduplikasi kunci, tugas `done` bertahan, langkah panduan masuk sebagai `source='guide'`, lowongan pengguna lain → 404, tamu → 401.

### 5.4 Frontend peta persiapan (S4)
1. Rute `/peta/[postingId]`: bilah progres, `RouteTimeline`, daftar `TaskItem`.
2. Centang tugas langsung ke Supabase (`tasks.status`), pembaruan optimistis.
3. Tambah tugas sendiri (`source='user'`), edit tanggal.
4. Kartu "Punya panduan magang dari kampusmu?" → alur 5.2.
5. Mobile: jalur vertikal.
**Verifikasi:** E2E menyelesaikan tugas dan progres berubah; tes komponen jalur.
- **Implementasi:** `app/(app)/peta/[postingId]/peta-client.tsx` (klien) + `page.tsx` (guard `requireUser`, `Suspense`); `lib/plan/view.ts` (`formatDue`, `progressOf`, `isUrgent`, `sourceLabel`, `timelineFor`); API client `buildPlan`, `extractGuide`; `GuideStepIndexes` (`guide_step_indexes`) di `POST /v1/postings/{id}/plan`; `PlanService` menghapus baris extraction panduan setelah langkahnya jadi tugas.
- Peta memanggil `POST /v1/postings/{id}/plan` (`regenerate=false`, sehingga kunjungan ulang tidak mengubah DB), menampilkan "N dari M selesai" + `Progress`, `RouteTimeline` horizontal di desktop dan vertikal di mobile, `TaskItem` dengan centang optimistis (update `tasks.status` via Supabase lalu rollback + refetch bila gagal), input tanggal per tugas (update `tasks.due_date`), form tambah tugas pengguna (`source='user'`), dan dialog panduan (`PasteBox` → `extractGuide` → pilih langkah → `buildPlan` dengan `guide_extraction_id` + `guide_step_indexes` + `regenerate=true`).
- **5.2b selesai di sini:** modal "Tempel panduan" dengan penjelasan privasi ("teksnya tidak disimpan; yang tersimpan hanya langkah yang kamu pilih sebagai tugas"), pilih langkah lewat centang, label tugas `Dari panduan yang kamu tempel`.
**Verifikasi (nyata):** 8 tes unit `lib/plan/view.test.ts` (tanggal "13 Nov"/"1 Agu", progres 2/4=50%, `urgent` < 3 hari tapi bukan tugas selesai, label sumber, timeline hari ini → 2 tanggal → tenggat, lewati tugas selesai, tanpa tenggat) + tipe/lint/test web 71 passed + build Partial Prerender `/peta/[postingId]`. E2E Playwright (magic link Mailpit → Supabase 57021 + API 8005): "0 dari 2 selesai | 0%", timeline "Hari ini 21 Des | Susun portofolio 27 Des | Rapikan CV 30 Des | Tenggat lamaran 6 Jan", centang tugas pertama → "1 dari 2 selesai | 50%", tambah "Minta tanda tangan dosen pembimbing" → 3 tugas, "1 dari 3 selesai | 33%", ubah tanggal ke 01/12/2026, dialog panduan menampilkan pesan ramah saat LLM tidak tersedia (502 → "Pembacaan otomatis sedang tidak tersedia"), axe WCAG 2A/AA 0 pelanggaran, mobile 360 px `overflowX = 0` dengan timeline vertikal, header sticky tidak menumpuk kartu (jarak 228 px). Sesudah verifikasi `supabase/config.jsonc` dikembalikan (port 54321).

### 5.5 Papan lamaran (S5)
1. `KanbanBoard` dengan `@dnd-kit/core` untuk seret dan **menu "Pindahkan ke…"** untuk keyboard dan layar sentuh.
2. Validasi transisi status di klien (fungsi `canMove(from,to)`) dan CHECK/trigger sisi DB bila perlu; `withdrawn` dari status mana pun sebelum `result`.
3. Kartu: posisi, organisasi, tenggat (`--warn` bila ≤ 3 hari), progres tugas.
4. Mobile: `BoardList` dengan chip status.
**Verifikasi:** tes `canMove`; E2E memindahkan kartu lewat menu.
- **Implementasi:** `lib/applications/status.ts` (`APPLICATION_STATUSES`, `canMove`, `allowedMoves`, `statusLabel`), `components/domain/application-card.tsx` (kartu + dialog "Pindahkan ke…" + `deadlineNote`), `kanban-board.tsx` (`DndContext` + `useDraggable`/`useDroppable` + `DragOverlay`, grid 6 kolom di `xl`), `board-list.tsx` (mobile, chip status), `app/(app)/papan/page.tsx` (muat `applications` + `postings` + `tasks(status)` lewat RLS) dan `papan-client.tsx` (optimistis, `withdrawn` ditampilkan terpisah, kartu kosong → ajakan tempel lowongan). Migrasi `20261221093000_application_status_guard.sql` (fungsi `application_can_move` + trigger `trg_applications_status_guard`). ADR `0010` untuk `@dnd-kit/core` + `@dnd-kit/utilities`.
- Catatan rute: `papan/page.tsx` kini membaca data di server (satu query bertingkat) dan menyerahkan interaksi ke klien; tidak ada perubahan API FastAPI.
**Verifikasi (nyata):** 6 tes `status.test.ts` + 7 tes komponen `board.test.tsx` (kartu, menu berisi pilihan sah saja, menu nonaktif di status final, 6 kolom, filter chip, ambang tenggat) + 1 tes klien tersembunyi; web 83 passed, lint/typecheck/check:tokens/build hijau. Trigger DB diuji langsung: `preparing → applied` ditolak (`ERROR: transisi status lamaran tidak sah`, SQLSTATE 23514), `preparing → ready` diterima; `application_can_move` mengembalikan true/false sesuai diagram D10. E2E Playwright (magic link Mailpit, Supabase 57021 + web 3000): kartu "PR Intern" di kolom Persiapan → menu berisi "Siap, Tarik lamaran" → kartu pindah ke kolom Siap dan baris DB `status` berubah; diulang untuk `applied → interview → result`; axe WCAG 2A/AA **0 pelanggaran** (setelah memperbaiki kontras tab aktif `text-blue` → `text-action` dan chip saran di `/mulai`); mobile 360 px `overflowX = 0`, `BoardList` tampil dengan chip "Semua (1) / Hasil (1)"; keenam kolom muat tanpa potongan di 1280 px.

### 5.6 Pengingat email
1. Setiap kali `applications.deadline` diatur/diubah dan consent `reminders` aktif: buat/ubah baris `reminders` untuk `d7, d3, d1` (`send_on = deadline − n`), lewat fungsi API atau trigger.
2. `email_service`: Resend (atau penyedia lain) dengan templat teks Indonesia dan tautan berhenti berlangganan bertanda tangan (HMAC) yang menulis `consents(granted=false)`.
3. `POST /internal/cron/reminders`: verifikasi `x-cron-secret`; pilih `send_on <= today and sent_at is null` untuk aplikasi belum `applied`; kirim; set `sent_at`; tangkap galat ke `error`. Idempoten.
4. Jadwalkan dengan pg_cron + pg_net (lihat komentar di `001_init.sql`) atau GitHub Actions terjadwal sebagai alternatif.
**Verifikasi:** tes: satu email per (aplikasi, jenis); tidak mengirim ke yang sudah `applied`; berhenti berlangganan mencegah pengiriman.
- **Implementasi:** migrasi `20261221120000_reminders_sync.sql` (`reminders_consent_granted`, `sync_reminders`, trigger `trg_applications_sync_reminders` pada `applications` insert/update `deadline`/`status` + `trg_consents_sync_reminders` pada `consents` insert purpose `reminders`; consent dicabut, tenggat kosong, atau status di luar `saved`/`preparing`/`ready` → baris pengingat dihapus; tenggat berubah → `send_on` ikut dan `sent_at` direset); `app/email_service.py` (`EmailSender`, `ResendSender` ke `https://api.resend.com/emails`, `FakeSender`, `unsubscribe_token`/`verify_unsubscribe_token` HMAC-SHA256, `reminder_email` teks Indonesia tanpa data profil); `app/reminder_service.py` (`ReminderService.run(today)`: pilih `reminders` `send_on <= today` & `sent_at is null`, cek consent terakhir, ambil email lewat `SupabaseAdmin.auth_user` (GoTrue admin), kirim, set `sent_at`/`error`, lewati dan hapus baris untuk lamaran berstatus tidak eligible); `app/routers/internal.py` (`POST /internal/cron/reminders` + `routers/internal_auth.py` cek `x-cron-secret` dengan `hmac.compare_digest`); `app/routers/reminders.py` (`GET /v1/email/unsubscribe?token=` → tulis `consents(granted=false, policy_version='v1')` + halaman HTML Indonesia); `EMAIL_PROVIDER` (`resend`/`fake`), `EMAIL_UNSUBSCRIBE_SECRET` (fallback `CRON_SHARED_SECRET`), `WEB_APP_URL`, `API_PUBLIC_URL` di `config.py`. Penjadwal: `.github/workflows/reminders.yml` (harian 01:00 UTC, memanggil endpoint dengan `vars.API_PUBLIC_URL` + `secrets.CRON_SHARED_SECRET`, dilewati bila belum diatur) atau `pg_cron`+`pg_net`.
**Verifikasi (nyata):** 7 tes unit `test_reminder_service.py` + 7 tes `test_reminders_api.py` + 3 tes integrasi `test_reminders_flow.py` (trigger: consent menyala → `d7 2026-12-20`/`d3 2026-12-24`/`d1 2026-12-26` untuk tenggat 27; tenggat pindah → `send_on` ikut & `sent_at` direset; consent dicabut / status `applied` → baris hilang; cron mengirim `d3`+`d7` sekali lalu `sent=0` dijalankan ulang; lamaran `applied` tanpa baris pengingat; tautan unsubscribe menulis `granted=false` dan baris hilang). Suite API lengkap 143 passed. Uji HTTP nyata pada API lokal (port 8005, Supabase 57021): `POST /internal/cron/reminders` tanpa header → 401, header salah → 401 problem, `EMAIL_PROVIDER=fake` + header benar → `{"sent":1,"failed":0,"skipped":0}` dan `sent_at` terisi untuk `d7` saja, panggilan kedua → `{"sent":0,...}`; `GET /v1/email/unsubscribe?token=<HMAC>` → 200 "Pengingat dimatikan", consent terbaru `granted=false`, baris pengingat kosong; token palsu → 400; email belum dikonfigurasi → 503.
**Selesai Fase 5 bila:** dari posting terkonfirmasi, pengguna mendapat peta persiapan, mengelola papan, dan menerima pengingat.

---
## FASE 6 — Privasi, akun, dan pengerasan keamanan (2 hari)
**Baca:** `08`, `04` §8.
1. **Persetujuan:** gerbang di UI dan API — "Simpan teks lowongan" mati bawaan; `postings.source_text` hanya terisi bila aktif; "Simpan transkrip" untuk Latihan.
- **Implementasi (6.1):** API sudah memegang gerbangnya sejak 4.1 — `ConfirmService._source_text` menolak menyimpan `source_text` bila baris `consents` terbaru untuk `store_posting_text` bukan `true` (dan 422 bila hash tidak cocok; ks. `test_extractions_flow.py::test_source_text_is_stored_only_with_consent`). UI kini tidak lagi mengirim teks mentah saat izin mati: `lib/consents.ts` → `sourceTextPayload(granted, text)`; hook `lib/hooks/use-consents.ts` membaca baris `consents` terbaru lewat Supabase (default semua `false` selama memuat/gagal); `app/hasil/[id]/hasil-client.tsx` dan `app/hasil/tamu/page.tsx` memakainya di payload konfirmasi. Bila izin mati dan teks masih ada di tab, halaman hasil menampilkan catatan di atas kartu dengan tautan ke `/akun` (“Teks lowongan tidak disimpan ke akunmu… Nyalakan di halaman Akun”).
- **Simpan transkrip (Latihan):** saklar `store_practice_transcript` sudah ada di `/akun` (mati bawaan) dan `practice_turns` belum ditulis kode mana pun sampai Fase 8; gerbang API-nya dibangun bersama `POST /v1/practice/sessions` (8.1) dan dicatat di `docs/11` C19.
**Verifikasi:** 2 tes baru `sourceTextPayload` di `lib/consents.test.ts` (total 5 tes: izin mati/kosong → null); E2E Playwright (Supabase 57021, API 8005 `LLM_PROVIDER=fake`, web 3000) — (a) akun baru, consent bawaan mati: catatan tampil, `POST /confirm` terkirim tanpa teks, `postings.source_text = null`; (b) nyalakan “Simpan teks lowongan” di `/akun` (`aria-checked` false → klik → baris `consents` terbaru `granted=true`), ulang tempel + konfirmasi: catatan hilang dan `source_text` sama persis dengan teks tempelan; (c) alur tamu → masuk akun baru → konfirmasi: `source_text = null`; tidak ada galat JS.
2. **Halaman privasi** statis berbahasa Indonesia: data yang dikumpulkan, tujuan, penyedia pihak ketiga, retensi, hak pengguna, kontak.
- **Implementasi (6.2):** rute publik `/privasi` (static prerender, tanpa login) dengan `lib/copy/privacy.ts` sebagai satu sumber teks (versi `v1` — sama dengan `POLICY_VERSION` di `lib/consents.ts`); bagian: Data yang kami simpan · Untuk apa data dipakai · Yang tidak kami simpan · Siapa yang memproses · Berapa lama disimpan · Hakmu · Kontak, plus daftar isi ber-anchor dan kartu kontak. Tautan masuk dari nav beranda (`/privasi`) dan dari halaman Akun ("Baca kebijakan privasi").
**Verifikasi:** 5 tes `privacy.test.ts` (urutan bagian sesuai daftar periksa, versi selaras consent, pihak ketiga & batas AI disebut, tiap butir punya istilah+penjelasan, tautan kontak https) + 2 tes render jsdom (`page.test.tsx`: h1, 7 h2, tautan kontak, daftar isi 7 tautan); web 92 passed, lint/typecheck/check:tokens/build hijau, `/privasi` tercetak sebagai `○ (Static)`. E2E Playwright: HTTP 200, 7 bagian + 28 butir, "Berlaku sejak 22 Desember 2026 · versi v1", anchor `#hak` melompat benar, nav beranda → `/privasi` berfungsi, axe WCAG 2A/AA **0 pelanggaran** di 1280 px dan 360 px, `overflowX = 0`, tanpa galat JS; screenshot desktop + mobile diperiksa manual (hierarki judul, daftar istilah, kartu kontak navy).
3. **Ekspor:** `GET /v1/me/export` mengumpulkan semua baris pengguna ke satu JSON (profil, consent, posting, kelayakan, aplikasi, tugas, sesi latihan ringkasan).
- **Implementasi (6.3):** `app/export_service.py` — `ExportService.build(user_id, email)` membaca 11 tabel (`profiles` → `profile` tunggal, `consents`, `postings`, `extractions`, `extraction_corrections`, `eligibility_runs`, `applications`, `tasks`, `reminders`, `practice_sessions`, `practice_turns`) lewat `SupabaseAdmin` (service role) dengan filter `user_id=eq.…`, kolom eksplisit per tabel (tanpa `cost_usd`/`latency_ms`/hash internal; `llm_usage`/`audit_logs`/`feedback` tidak diikutkan) dan urutan tetap; `schema_version: 1`, `exported_at`, `account`. `app/routers/me.py` `GET /v1/me/export` (Bearer; tamu 401; batas `EXPORT_LIMIT = "12/hour"` di `ratelimit.py`; header `Content-Disposition` `internsync-export-YYYY-MM-DD.json`; 503 bila service belum siap); `app.state.export_service` di lifespan.
- **UI:** tombol "Ekspor data saya" di `/akun` aktif (`lib/api/client.ts::exportMyData`, `lib/export.ts::exportFilename/downloadJson` → blob + tautan unduhan, pesan status "Ekspor diunduh ke perangkatmu.", galat lewat `problemMessage`); tombol "Hapus akun" masih bertanda "Segera" sampai 6.4; copy `danger.hint` diperbarui; catatan `/privasi` disesuaikan (ekspor aktif, hapus menyusul).
**Verifikasi (nyata):** 6 tes `tests/test_export_api.py` (semua tabel terfilter `user_id` + kolom persis, header unduhan, profil kosong → `null`, tamu 401, service null 503, nama berkas per hari) + 2 tes integrasi `tests/integration/test_me_export.py` (dua pengguna nyata: arsip hanya memuat baris pemilik, `source_text` ikut, ringkasan latihan ikut, teks tidak memuat judul/`id` pengguna lain; tanpa Bearer 401) → suite API 151 passed, ruff + mypy bersih. Web: 1 tes `lib/export.test.ts` (nama berkas), 93 passed, lint/typecheck/check:tokens/build hijau, OpenAPI + `schema.d.ts` digenerasi ulang. E2E Playwright (Supabase 57021 + API 8005 + web 3000, magic link): klik "Ekspor data saya" memicu unduhan `internsync-export-2026-12-22.json`; isi: `schema_version 1`, `account` cocok email & user_id, 11 kunci tabel, `profile` Ilmu Komunikasi/6, consent `store_posting_text:true`, posting "PR Intern E2E 63" + `source_text`, 1 lamaran, tugas "Rapikan CV"; data pengguna lain ("Rahasia Orang Lain" + id) tidak ada; pesan "Ekspor diunduh ke perangkatmu." tampil; screenshot diperiksa (tombol ekspor aktif, hapus masih Segera).
4. **Hapus akun:** UI dua langkah (ketik "HAPUS"), `DELETE /v1/me` (header `X-Confirm-Delete`) memakai Supabase Admin API untuk menghapus `auth.users`; tes tidak ada baris tersisa.
- **Implementasi (6.4):** `SupabaseAdmin.delete_auth_user(user_id)` (GoTrue admin `DELETE`, 404 dianggap sukses) di `app/db.py`; `DELETE /v1/me` di `app/routers/me.py` — `CurrentUser` (tamu 401), header `X-Confirm-Delete` diperiksa setelah trim/lowercase dan harus `true` (selain itu `400 bad_request` "Konfirmasi diperlukan"), `DELETE_ACCOUNT_LIMIT = "6/hour"`, respons `{"deleted": true}`, 503 bila admin belum siap. UI `/akun`: tombol "Hapus akun" membuka dialog (`ui/dialog`) berisi peringatan dan input; tombol destruktif nonaktif sampai isian persis `HAPUS`; saat sukses `auth.signOut({ scope: "local" })` dijalankan **lebih dulu** (token masih sah → tidak ada 403 logout GoTrue untuk pengguna yang sudah dihapus), lalu `deleteAccount(token)`, toast "Akunmu sudah dihapus.", `router.replace("/")`. Badge "Segera" dihapus; catatan `/privasi` diperbarui.
**Verifikasi (nyata):** 5 tes unit `tests/test_delete_account_api.py` (tanpa header 400, header salah 400 tanpa menyentuh admin, `true` → 200 + admin dipanggil, case-insensitive, tamu 401, admin null 503) + 1 tes integrasi `tests/integration/test_me_delete.py` (dua pengguna nyata: DELETE → 200; `auth_user` → None; semua tabel milik pemilik 0 baris; data tetangga utuh; panggilan kedua 200 idempoten dan tetap tanpa baris) → suite API 157 passed, ruff + mypy bersih. Web 93 passed, lint/typecheck/check:tokens/build hijau; OpenAPI + `schema.d.ts` digenerasi ulang. E2E Playwright: dialog "Hapus akun dan semua datanya?"; tombol konfirmasi disabled untuk isian kosong dan `hapus` (huruf kecil), aktif setelah `HAPUS`; klik → redirect `/` + toast "Akunmu sudah dihapus."; `GET /auth/v1/admin/users/{id}` → 404; hitungan REST pada 9 tabel (profiles, consents, postings, applications, tasks, eligibility_runs, reminders, practice_sessions, practice_turns) → 0 baris; kunjungan ulang `/akun` → `/masuk`; tidak ada galat JS maupun respons ≥ 400; screenshot dialog diperiksa manual.
5. **Header keamanan** di `next.config.ts` (CSP, HSTS, Referrer-Policy, X-Content-Type-Options, Permissions-Policy `microphone=(self)`); CORS API dibatasi.
- **Implementasi (6.5):** `apps/web/lib/security-headers.ts` (`buildContentSecurityPolicy`, `buildSecurityHeaders`) dipasang ke `apps/web/next.config.ts` (`headers()` untuk `/(.*)` dan `poweredByHeader: false`): mengirim 6 header (`Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(), payment=(), usb=(), microphone=(self)`). `connect-src` hanya mengizinkan `'self'`, origin `NEXT_PUBLIC_SUPABASE_URL` (+ `ws:`/`wss:`), dan origin `NEXT_PUBLIC_API_URL`; `'unsafe-eval'` hanya aktif di dev; `upgrade-insecure-requests` hanya aktif di produksi saat semua origin jauh `https://` (agar HTTP lokal tidak pecah). Opsi nonce CSP vs static/PPR dicatat di `docs/11` C22. Di API: `Settings.allowed_origins_list` (`apps/api/app/config.py`) memangkas trailing `/` dan menolak wildcard `*` (`ValueError`); `SecurityHeadersMiddleware` (`apps/api/app/middleware.py`) menambahkan `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` ke semua respons JSON/galat/HTML; `CORSMiddleware` (`apps/api/app/main.py`) mengekspos `X-Request-Id`, `X-Guest-Remaining`, dan `Content-Disposition`.
**Verifikasi (nyata):** Web: 7 tes baru `lib/security-headers.test.ts` → total 100 passed (19 berkas), `lint`, `typecheck`, `check:tokens`, `build` hijau. API: 6 tes baru `tests/test_security_headers.py` → 131 passed (32 integrasi skipped tanpa env lokal), `ruff` + `mypy` bersih (31 berkas). `curl -sSI` pada web `http://localhost:3000/` & `/privasi` → 6 header keamanan aktif, tanpa `X-Powered-By`; pada API `127.0.0.1:8005/healthz` & preflight `OPTIONS /v1/extractions` → `Origin: http://localhost:3000` mengembalikan `200 OK` + `Access-Control-Allow-Origin` + `Access-Control-Expose-Headers` + 3 header keamanan, sedangkan `Origin: https://evil.example` ditolak (`400 Bad Request` pada preflight, tanpa `Access-Control-Allow-Origin`). E2E Playwright (`/` → `/privasi` → `/masuk` → ekstraksi tamu lintas origin ke API → `/hasil/tamu` "PR Intern"): **0** error konsol/JS, axe WCAG 2A/AA **0** pelanggaran di 3 rute, **0** pelanggaran CSP pada `/`, `/privasi`, dan `/hasil/tamu` (di `/masuk` tercatat 1 probe `new Function` dari Zod v4 yang diblokir CSP sebagaimana mestinya dan jatuh mulus ke mode non-JIT tanpa galat).
6. **Batas laju** aktif di semua endpoint mahal; log tanpa data pribadi; `request_id`.
- **Implementasi (6.6):** `apps/api/app/logging.py` mengonfigurasi `structlog` JSON satu baris ke stdout dengan processor `scrub_pii` (meredaksi kunci sensitif seperti `email`, `authorization`, `token`, `secret`, `source_text`, `transcript`, `profile`, `payload`, `body` serta pola email/Bearer/JWT/query token/telepon/NIK) dan menonaktifkan `uvicorn.access` (juga `--no-access-log` di `apps/api/Dockerfile`) agar query string seperti `?token=…` tidak pernah bocor. `RequestIdMiddleware` (`apps/api/app/middleware.py`) mensanitasi `x-request-id` (`^[A-Za-z0-9._-]{1,64}$`; selain itu cetak `uuid4().hex` baru), mengikatnya ke `structlog.contextvars`, dan mencatat `http_request` (`request_id`, `method`, `path` tanpa query, `status_code`, `duration_ms`). `handle_unexpected_error` (`apps/api/app/errors.py`) mencatat `unhandled_exception` hanya dengan `request_id` + `error_type` tanpa pesan galat/PII. Batas laju `slowapi` (`apps/api/app/ratelimit.py`) kini aktif di seluruh endpoint mahal/tulis: `POST /v1/extractions` (`30/hour` user, `5/hour/IP` tamu), `POST /v1/extractions/confirm` & `POST /v1/extractions/{id}/confirm` (`30/hour`), `POST /v1/postings/{id}/eligibility` (`60/hour`), `POST /v1/postings/{id}/plan` (`60/hour`), `GET /v1/me/export` (`12/hour`), `DELETE /v1/me` (`6/hour`), dan `GET /v1/email/unsubscribe` (`30/hour`). OpenAPI dan tipe web diregenerasi.
**Verifikasi (nyata):** 10 tes baru `tests/test_logging_and_ratelimit.py` (redaksi kunci/pola PII, log `http_request` tanpa query token + `uvicorn.access.disabled`, sanitasi `x-request-id` buruk/CRLF/spasi/>64, galat 500 tanpa PII, seluruh 8 endpoint mahal terdaftar di `limiter._route_limits`, penegakan `429 rate_limited` + `request_id` pada `unsubscribe` ke-31 dan `confirm` ke-31) → suite API `141 passed, 32 skipped`, `ruff` + `mypy` bersih (32 berkas). Uji server nyata `uvicorn` port 8005: `GET /healthz` (`x-request-id: uji-6.6-live`) → 200; `GET /v1/email/unsubscribe?token=rahasia-super-token` → 400; panggilan ke-31 → `429` dengan `x-request-id: uji-6.6-n31`; stdout tepat `32` baris JSON bersih dengan `TOKEN_LEAKS=0`; port 8005 dimatikan setelah uji.
7. CI: `pip-audit`, `npm audit --omit=dev`, gitleaks.
- **Implementasi (6.7):** `.github/workflows/security.yml` (berjalan di `push`, `pull_request`, `schedule` Senin 02:00 UTC, dan `workflow_dispatch`) dengan 3 job paralel: `pip-audit` (`uv export --frozen --no-dev` untuk `apps/api` dan `packages/ai` → `uvx pip-audit --no-deps --disable-pip`), `pnpm-audit` (`pnpm audit --prod --audit-level=high`, padanan `npm audit --omit=dev` karena repo memakai `pnpm-lock.yaml`), dan `gitleaks` (`fetch-depth: 0`, biner terkunci `v8.24.2`, `gitleaks git --redact --no-banner`). Ditambahkan juga `.github/dependabot.yml` (mingguan untuk `github-actions`, `npm` web, `uv` api & ai) sesuai `docs/08` §3.
**Verifikasi (nyata):** Validasi YAML `.github/workflows/security.yml` & `.github/dependabot.yml` lolos; audit lokal: `pnpm audit --prod --audit-level=high` → `No known vulnerabilities found` (exit 0), `uvx pip-audit` untuk `apps/api` & `packages/ai` → keduanya `No known vulnerabilities found` (exit 0), `gitleaks git --redact --no-banner` (59 commit, 1,89 MB) → `no leaks found` (exit 0); CI PR #44 menjalankan dan meluluskan 8 check (5 required + `pip-audit`, `pnpm-audit`, `gitleaks`).
**Selesai Fase 6 bila:** daftar periksa `08` §6 terpenuhi. *(Seluruh butir Fase 6.1–6.7 selesai dan terverifikasi.)*

---
## FASE 7 — Evaluasi dan Jalur B (paralel dari Fase 3, ~7 hari)
**Baca:** `09`, `03` §3.3.

### 7.1 Infrastruktur golden set (Yoga)
1. Format label `eval/golden/golden.jsonl`: `{id, source_ref, org, lang, format, text, labels: {<bidang>: {value, status}}}`; berkas dikunci dengan hash di `eval/golden/GOLDEN.sha256` (CI gagal bila berubah tanpa ADR).
2. Pemuat dan validator (skema).
- **Implementasi (7.1):** `eval/pyproject.toml` + `eval/uv.lock` (proyek uv Python 3.12 memakai `internsync-ai` editable + `pydantic` + `jsonschema`, tanpa dependensi pihak ketiga baru); `eval/golden/schema.json` (JSON Schema Draft 2020-12 ketat untuk 17 bidang `JOB_REQUIREMENT_FIELDS`, aturan `tidak_disebutkan → null` dan `ditemukan → non-null`, enum `work_mode`/`program_type`, `min_gpa` 0–4, `min_semester` 1–14/`"akhir"`, tanggal `YYYY-MM-DD`); `eval/loader.py` (`GoldenExample`, `LabelValue`, `GoldenLockError`, `GoldenValidationError`, `compute_sha256`, `verify_lockfile`, `load_golden_set`, `check_org_disjoint`, CLI `--check` & `--write-lock`); `eval/golden/golden.jsonl` dan `eval/golden/smoke.jsonl` berisi **seed v0: 20 lowongan berlabel manual** (20 organisasi berbeda; 4 format `daftar=6, paragraf=5, poster=5, tabel=4`; 3 bahasa `id=11, mixed=5, en=4`; 340 label bidang: `295 ditemukan, 42 tidak_disebutkan, 3 ambigu`; mencakup kasus tepi `docs/09` §2, tanpa pra-label LLM — dicatat di `docs/11` C23 menjelang ekspansi 100–150 berlabel ganda pada 7.3) terkunci di `eval/golden/GOLDEN.sha256` (LF murni). CI `.github/workflows/eval.yml` (`eval-smoke`) dan `.pre-commit-config.yaml` (ruff) kini langsung memverifikasi `eval/` (`uv sync --frozen`, `ruff`, `mypy`, `pytest`, `python loader.py --check`).
**Verifikasi (nyata):** `cd eval && uv sync --frozen && uv run ruff check . && uv run mypy && uv run pytest -v && uv run python loader.py --check` → 8 tes lulus (`tests/test_loader.py`: golden & smoke lulus skema + lockfile + keberagaman, manipulasi 1 byte ditolak `GoldenLockError`, baris rusak/berkas hilang ditolak, bidang tak dikenal / status-nilai tak cocok / tipe salah / ID duplikat ditolak `GoldenValidationError`, `min_semester="akhir"` & `status="ambigu"` diterima, `check_org_disjoint` mendeteksi irisan case-insensitive, CLI `--check` exit 0); `loader.py --check` → `OK: 2 berkas terkunci di GOLDEN.sha256; golden=20 baris, smoke=20 baris.` (`dc3abd3ad86b…`, `CR=0`); `packages/ai` `uv run pytest -q` → 346 passed.

### 7.2 Harness (Yoga)
`eval/harness.py` dengan argumen `--set --tiers --seed`; hitung kecocokan persis, F1 per bidang, halusinasi, koreksi (dari data uji bila ada), biaya, latensi; tulis `eval/reports/<pipeline_version>.{json,md}`. `make eval-smoke` menjalankan 20 lowongan; hubungkan ke CI dengan ambang regresi.
- **Implementasi (7.2):** `eval/metrics.py` (kanonisasi nilai memakai normalizer `packages/ai`, F1 per bidang untuk 17 bidang & macro 5 bidang inti `min_semester`/`accepted_majors`/`min_gpa`/`deadline`/`required_documents`, kecocokan persis, tingkat halusinasi kutipan tak valid + `false_fill_rate`, tingkat koreksi opsional, latensi p50/p95, biaya USD, pengelompokan kasus gagal per format & bahasa, `check_regression`, dan `render_markdown_report`); `eval/harness.py` (CLI `--set`, `--tiers` mendukung `rules|ner|llm` & `t1|t2|t3|all` untuk ablasi/cascade, `--seed`, `--pipeline-version`, `--out-dir`, `--baseline`, `--max-f1-drop`, `--max-hallucination`, `--corrections`, `--model`; menulis `<pipeline_version>.{json,md}` LF murni dan keluar kode `2` saat regresi). Laporan baseline Tier 1 diarsipkan di `eval/reports/0.1.0-rules-smoke.{json,md}` & `eval/reports/smoke-baseline.json`. `Makefile` (`eval-smoke` & `eval-full`) dan `.github/workflows/eval.yml` (`make eval-smoke`) kini aktif penuh dengan gerbang regresi pada setiap PR (tanpa biaya LLM di CI).
**Verifikasi (nyata):** `cd eval && uv sync --frozen && uv run ruff check . && uv run mypy && uv run pytest -q && uv run python loader.py --check` → **18 passed** (`test_loader.py` 8, `test_metrics.py` 5, `test_harness.py` 5: parsing tier, smoke Tier 1, cascade & LLM-only ablasi dengan `FakeLLMClient`, penulisan `.json`/`.md`, gerbang regresi exit 2), `ruff` + `mypy --strict` (6 berkas) bersih. Eksekusi nyata `make eval-smoke` (`harness.py --set smoke --tiers rules --seed 42 --pipeline-version smoke.local --baseline reports/smoke-baseline.json`, n=20): `core_f1=0.5903`, `overall_f1=0.4875`, `exact=44.71%`, `halluc=0.00%` (0/141), `false_fill=0.00%` (0/42), `p50=10.25 ms`, `p95=76.12 ms`, `cost=$0.000000`, gerbang regresi LULUS (exit 0); F1 tertinggi Tier 1: `work_mode=0.9744`, `duration_months=0.9474`, `program_type=0.9412`, `min_semester=0.8125`, `required_documents=0.7579`, `min_gpa=0.7368`. `packages/ai` `uv run pytest -q` → 346 passed.

### 7.3 Pengumpulan dan pelabelan (Caca)
1. Kumpulkan 150 lowongan publik yang sah (variasi bidang, organisasi, format, bahasa); catat tautan, tanggal, organisasi di spreadsheet.
2. Siapkan pedoman pelabelan (aturan di `09` §3, tiga contoh benar/salah) dan alat (Label Studio atau spreadsheet).
3. Dua pelabel terpisah; hitung kappa; adjudikasi selisih; kunci golden set.
4. Data latih terpisah (500+): pra-label LLM, koreksi manusia, audit acak 10%.

### 7.4 Baseline Jalur A dan pemilihan model LLM (Yoga)
Jalankan harness untuk 2–3 kandidat LLM pada golden set; pilih berdasarkan F1, halusinasi, biaya, latensi; tulis ADR; set `LLM_MODEL_EXTRACT`.
- **Implementasi (7.4):** `packages/ai/src/internsync_ai/llm/pricing.py` & `usage.py` menambahkan tarif standar model Gemini (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-3-flash-preview`, `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.5-flash`) serta `normalize_model_name`/`resolve_price` (menangani prefix `models/` dari endpoint OpenAI-compatible Gemini); `eval/harness.py` & `eval/metrics.py` menambahkan pelacakan `error_count` dengan fallback aman ke Tier 1 saat LLM gagal/timeout, opsi `--delay-ms`, serta mode `--compare` / `render_comparison_table` untuk tabel ablasi. Arsip laporan nyata di `eval/reports/0.1.0-cascade-gemini-{3.5-flash-lite,3.1-flash-lite,3-flash-preview}.{json,md}`, `eval/reports/0.1.0-llm-gemini-3.5-flash-lite.{json,md}`, dan tabel perbandingan `eval/reports/jalur-a-comparison.md`. Keputusan pemilihan `LLM_MODEL_EXTRACT=gemini-3.5-flash-lite` dicatat di `docs/adr/0011-pemilihan-model-llm-jalur-a.md`, `apps/api/.env.example`, dan `docs/11` C1 (dengan syarat verifikasi ulang sesudah ekspansi 7.3).
**Verifikasi (nyata):** Benchmark live pada `eval/golden/golden.jsonl` (seed v0, n=20, seed=42, profil tidak pernah dikirim) melalui Gemini OpenAI-compatible endpoint:
  - `rules` saja: `core_f1=0.5903`, `overall_f1=0.4875`, `halluc=0.00%`, `false_fill=0.00%`, `p50=10.2ms`, `cost=$0`.
  - **`rules,llm` + `gemini-3.5-flash-lite` (dipilih, ADR 0011):** `core_f1=0.9105` (melampaui target ≥ 0,85; `deadline=1.0000`, `min_gpa=1.0000`, `accepted_majors=0.9176`, `min_semester=0.9143`, `required_documents=0.7207`), `overall_f1=0.6874`, `exact=66.2%`, `halluc=0.00%` (0/224), `false_fill=0.00%` (0/42), `galat=0/20`, `p50=3229.5ms`, `p95=4827.5ms`, `cost=$0.003365/ekstraksi` (total `$0.067307`).
  - `rules,llm` + `gemini-3.1-flash-lite`: `core_f1=0.8935`, `overall_f1=0.6766`, `halluc=0.00%`, `galat=1/20`, `p50=1609.0ms`, `p95=5711.0ms`, `cost=$0.001330/ekstraksi` (sunset path).
  - `rules,llm` + `gemini-3-flash-preview`: `core_f1=0.7152`, `galat=15/20` (timeout 20 dtk), `p50=13842.1ms`, `p95=60276.5ms`. (`gemini-2.5-*` mengembalikan HTTP 404 untuk pengguna baru.)
  - Ablasi `llm` saja + `gemini-3.5-flash-lite`: `core_f1=0.8605`, `overall_f1=0.8662`, `halluc=0.00%`, `false_fill=2.38%`, `galat=2/20`, `p50=2606.1ms`, `cost=$0.003857/ekstraksi` (membuktikan cascade `rules,llm` unggul +0,0500 pada F1 inti, 0% false fill, dan 12,7% lebih hemat).
  - Suite tes: `packages/ai` 347 passed (`ruff` + `mypy` bersih), `eval` 19 passed (`ruff` + `mypy` + `loader.py --check` + `eval-smoke` baseline lulus), `apps/api` unit suite hijau.

### 7.5 Jalur B: NER (Yoga, paralel)
1. `ml/prepare_data.py`: ubah data latih ke token + label BIO, pembagian per organisasi.
2. `ml/train_ner.py`: `AutoModelForTokenClassification`, jendela geser, `seqeval`, 3 seed, early stopping; log metrik; simpan model terbaik.
3. Evaluasi pada golden set (cascade penuh dan Tier 2 saja) vs Jalur A; laporan ablasi.
4. Bila menang: ekspor (ONNX opsional), muat di `NER_MODEL_PATH`, aktifkan `ner_enabled`; bila tidak, catat sebagai hasil dan tetap Jalur A (ADR).

### 7.6 Penyetelan kecocokan keterampilan
Kumpulkan 100 pasangan (keterampilan profil, keterampilan syarat) berlabel cocok/tidak; setel ambang embedding; simpan di konfigurasi dan laporan.
- **Implementasi (7.6):** `eval/golden/skill_pairs.jsonl` (100 pasangan berlabel manual: 25 `exact_alias`, 25 `semantic_close`, 30 `hard_negative`, 20 `unrelated`) terkunci di `eval/golden/SKILL_PAIRS.sha256` (diverifikasi otomatis di `.github/workflows/eval.yml`); `eval/skill_eval.py` (pemuat, pemeriksa hash, evaluator `alias-only`, sapuan ambang cosine `0.50..0.96` step `0.02`, renderer JSON/Markdown) + 5 tes di `eval/tests/test_skill_eval.py`. Eksperimen offline lokal dijalankan tanpa menambah dependensi produksi (`uv run --no-project --with sentence-transformers`) membandingkan `intfloat/multilingual-e5-small` vs `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` dan diarsipkan di `eval/reports/skill-matching-tuning.{json,md}`. Konfigurasi `schema/weights.yaml` dan default `packages/ai/src/internsync_ai/eligibility/weights.py` diperbarui ke `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` dengan ambang `0.74` (`enabled: false` tetap bawaan di MVP sesuai `docs/11` C7 & C15, dicatat di `docs/adr/0012-penyetelan-kecocokan-keterampilan.md`).
**Verifikasi (nyata):** Sapuan 100 pasangan berlabel (100% lokal, tanpa API AI eksternal):
  - `alias-only` (`USE_EMBEDDINGS=false`): Precision `1.0000`, Recall `0.5800`, F1 `0.7342`, Akurasi `79.0%`, Recall Semantik `16.0%`, Hard-Negative FP `0/30`.
  - `intfloat/multilingual-e5-small` (default lama `0.82` → Precision `0.5402`, Hard-Negative FP `29/30`; terbaik di `0.94` → F1 `0.7500`, Recall Semantik `20.0%`).
  - **`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (dipilih, ADR 0012):** F1 puncak di `0.56` (`F1=0.8660`, `P=0.8936`, `sem_R=68.0%`, Hard-Neg FP `5/30`); **titik operasi presisi tinggi di `0.74`** (`P=0.9722`, `R=0.7000`, `F1=0.8140`, Akurasi `84.0%`, `sem_R=40.0%`, Hard-Neg FP `1/30`); titik nol-FP di `0.80` (`P=1.0000`, `F1=0.7952`, Hard-Neg FP `0/30`).
  - Suite tes: `packages/ai` 347 passed (`ruff` + `mypy` bersih), `apps/api` 141 passed (32 skipped), `eval` 24 passed (`ruff` + `mypy` 8 berkas + `loader.py --check` + `skill_eval.py --check` + `eval-smoke` baseline lulus).
**Selesai Fase 7 bila:** laporan evaluasi Jalur A (dan B bila ada) terarsip dan ADR keputusan jalur ditulis. *(Seluruh komponen rekayasa Fase 7.1, 7.2, 7.4, dan 7.6 selesai & terarsip dengan ADR 0011 & 0012; 7.3 anotasi 150 lowongan publik adalah tugas manual tim dan 7.5 NER ditunda opsional sesuai `docs/11` C8.)*

---
## FASE 8 — Ruang Latihan (setelah Fase 3–6 stabil)
**Baca:** `07`, `prompts/interviewer.md`, `prompts/rubric.md`, `06` S6–S8.

### Tahap 1 — Suara dan karakter sederhana (~4 hari)
8.1 **Backend sesi:** tabel sudah ada. `POST /v1/practice/sessions` (buat sesi, pilih persona dan bank pertanyaan dari posting bila ada, kembalikan pertanyaan pertama); `POST /v1/practice/sessions/{id}/turns` (SSE: kirim riwayat ringkas + transkrip + metrik ke `LLMClient.chat(stream=True)`, kirim event `token`/`done`); `POST /v1/practice/sessions/{id}/finish` (rubrik berskema + agregasi metrik → `summary`). Semua lewat `usage_service` dan batas 10 sesi/hari. **Tes:** `FakeLLMClient`; batas sesi; tidak ada audio/profil di payload LLM.
- **Implementasi (8.1):** `schema/rubric.schema.json` + pembaruan terstruktur `prompts/interviewer.md` & `prompts/rubric.md`; paket baru `packages/ai/src/internsync_ai/practice/` (`types.py`, `personas.py` bank 3 pertanyaan per situasi + penyesuaian lowongan tanpa profil, `metrics.py` agregator tempo/filler/jeda, `dialog.py` streaming & sanitasi ≤ 40 kata + pertahanan prompt-injection, `rubric.py` validasi JSON berskema + 1× retry + fallback aman); penambahan `FakeLLMClient.stream_chat` dan `UsageRecord.kind` (`dialog`/`rubric`) di `packages/ai/src/internsync_ai/llm/` & `apps/api/app/usage_store.py`; di `apps/api`: `app/schemas/practice.py` (`extra="forbid"` menolak bidang audio), `app/practice_service.py` (batas 10 sesi/hari di DB, gerbang ganda consent `store_practice_transcript` **C19** dengan state sementara di memori yang langsung dihapus saat `/finish`, isolasi kepemilikan `404`, `503 budget_exhausted` sebelum SSE dibuka, `409` pada sesi selesai, idempoten `/finish`), `app/routers/practice.py` + `ratelimit.py` (`10/day`, `120/hour`, `30/hour`). OpenAPI & `apps/web/lib/api/schema.d.ts` diregenerasi.
**Verifikasi (nyata):** `packages/ai`: 8 tes baru `tests/test_practice.py` → total **355 passed**, `ruff` + `mypy --strict` (56 berkas) bersih. `apps/api`: `tests/test_practice_api.py` (sesi 3 pertanyaan + SSE `token`/`done` + rubrik STAR + `usage_store` `dialog`/`rubric`, consent OFF → 0 baris `practice_turns` & RAM dibersihkan, consent ON → baris tersimpan, batas 10 sesi/hari → 429, anggaran habis → 503 problem+json, tamu → 401, lintas pengguna → 404, bidang audio ditolak 422, 0 query `profiles`, 0 profil/audio di payload LLM) + `tests/integration/test_practice_flow.py` (Supabase + RLS di CI `rls`) + cakupan rate limit di `test_logging_and_ratelimit.py` → **144 passed, 33 skipped** lokal, `ruff` + `mypy` (35 berkas) bersih. `apps/web`: `gen:api`, `lint`, `check:tokens`, `typecheck`, `test` (128 passed) hijau. Uji HTTP/SSE nyata pada `uvicorn` + Gemini live terverifikasi untuk `/sessions` → `/turns` (`text/event-stream`) → `/finish`.
8.2 **Hook klien:** `useSpeechRecognition` (id-ID, interim, deteksi dukungan, akhir giliran saat hening ≥ 1,5 dtk), `useTts` (speechSynthesis id-ID), `useSessionMachine` (status `07` §3), pengukur level suara (`AudioContext` + `AnalyserNode` dari `getUserMedia`), `computeMetrics(transcript, timestamps)` (wpm, jeda, kata pengisi, durasi) dengan tes unit.
8.3 **UI:** S6 pilih situasi, S7 sesi (panggung navy, karakter 2D bergaya dengan status, level, caption, kontrol), S8 rangkuman; mode ketik sebagai alternatif; `DataFlowNote` sebelum mulai; bottom sheet transkrip di mobile.
8.4 **E2E dengan palsu:** ASR/TTS dipalsukan; sesi 3 pertanyaan selesai dan rangkuman tampil.
8.5 **Uji manual:** Chrome dan Edge, mic nyata, ruangan berisik/senyap; catat WER sampel.
**Selesai tahap 1 bila:** sesi lengkap berjalan, tanpa audio/transkrip tersimpan bawaan, rangkuman akurat terhadap data sesi.

### Tahap 2 — Karakter 3D VRM (~5 hari)
8.6 **Aset dan lisensi:** buat/pilih model VRM (VRoid Studio atau berlisensi), periksa lisensi, catat di ADR, simpan `apps/web/public/avatars/penguji.vrm` (≤ 15 MB).
8.7 **`AvatarStage` 3D:** `@react-three/fiber` + `three` + `@pixiv/three-vrm`; muat via `dynamic import` hanya di rute latihan; `GLTFLoader` dengan `VRMLoaderPlugin`; kamera dan cahaya sederhana; `useFrame` memanggil `vrm.update(delta)`.
8.8 **Animasi prosedural:** kedip acak (ekspresi `blink`), napas, anggukan saat `listening`, miring kepala saat `thinking`, arah pandang ke kamera.
8.9 **Gerak bibir:** TTS cloud yang mengembalikan audio → `AudioContext` → `AnalyserNode` → nilai `aa` halus (lerp); fallback ke `speechSynthesis` dengan gerak bibir berbasis pola sederhana.
8.10 **Kinerja dan fallback:** batasi pixel ratio, ukur FPS (target ≥ 30), fallback ke 2D bila WebGL gagal atau FPS < 20 selama 3 detik; tes komponen fallback.
**Selesai tahap 2 bila:** karakter 3D bergerak sinkron dan stabil di laptop menengah, dengan fallback.

### Tahap 3 — Reaksi adaptif (~3 hari)
8.11 `reactions.ts` (tabel `07` §8) sebagai fungsi murni `(metrics, state) -> Reaction`; tes unit tiap aturan.
8.12 Hubungkan reaksi ke animasi dan isyarat teks; tambahkan pengaturan "Reaksi karakter" (mati-hidup).
8.13 Uji kegunaan kecil (5–10 mahasiswa) khusus fitur latihan; SUS fitur.
**Selesai tahap 3 bila:** aturan teruji, tidak ada penghakiman pribadi dalam teks reaksi, dan uji kegunaan dicatat.

---
## FASE 9 — Pengerasan dan rilis (3 hari)
1. **Aksesibilitas:** jalankan axe di semua halaman; perbaiki; uji keyboard penuh; uji pembaca layar pada alur utama; verifikasi zoom 200%.
2. **Kinerja:** Lighthouse CI (LCP ≤ 2,5 s); pecah bundel (Three.js hanya di rute latihan); optimasi gambar.
3. **Observabilitas:** Sentry di web dan API; dashboard biaya `llm_usage`; peringatan anggaran 80%.
4. **Deploy:** proyek Vercel (web) dengan env; `Dockerfile` API (multi-stage, pengguna non-root) dan deploy ke Fly.io `sin` atau Render; domain dan HTTPS; Supabase proyek produksi (region Singapura), `supabase db push`; atur pg_cron.
5. **Staging → produksi:** E2E penuh di staging; rilis produksi lewat tag.
6. **Cadangan:** uji pemulihan dari backup.
7. **Dokumentasi:** perbarui `AGENTS.md`, README, ADR; tulis panduan pengguna singkat.
**Selesai Fase 9 bila:** URL publik aktif dan semua daftar periksa lulus.

---
## FASE 10 — Bukti PKM-KI (berjalan paralel sejak Fase 0)
**Baca:** `12-proposal-pkm-ki.md`.
1. **Logbook:** catat kegiatan mingguan bertanggal di Simbelmawa (siapa, apa, hasil).
2. **Arsip bukti** di `evidence/`: tangkapan layar bertanggal, laporan evaluasi, log uji, foto kegiatan.
3. **Survei kebutuhan** (≥ 100 mahasiswa) dan wawancara; ringkas hasilnya.
4. **Uji pengguna** (30–50): protokol `09` §7; hitung SUS dan waktu.
5. **Dokumen Teknis Produk:** susun dari `00`–`09` dan `13` (deskripsi dan fungsi, diagram sistem, spesifikasi teknis, daftar komponen/dependensi dari lockfile, proses produksi/deploy, hasil uji dan validasi, petunjuk penggunaan).
6. **Akun media sosial** khusus produk: rencana konten edukatif, jadwal.
7. **Proposal:** draf Bab 1–4 dari `12`; cek daftar periksa kepatuhan; uji similaritas ≤ 25%.
**Selesai Fase 10 bila:** semua bukti dan dokumen luaran tersedia sebelum batas unggah.

---
## Lampiran: perkiraan beban dan urutan paralel
| Minggu | Yoga | Mahardika | Devi | Caca |
|---|---|---|---|---|
| 1 | F0, F3.1–3.5 | F0.2, F1 | F2.1–2.3 | 7.3 pengumpulan, survei |
| 2 | F3.6–3.9, F4.1–4.3 | F3.10, F2.4 | F2.4–2.5, copy | 7.3 pelabelan, SOP/uji |
| 3 | F4.4–4.5, F5.1–5.3, 7.1–7.2 | F4.6, F5.4–5.5 | S3–S5 polesan | uji awal 10–15 |
| 4 | F5.6, F6, 7.4 | F6 UI, F9 awal | tinjauan, wireframe latihan | uji 30 pengguna, bukti |
| 5+ | F7.5 (B), F8 | F8 UI | F8 desain karakter | proposal, F10 |
Jika waktu mepet: potong Fase 8 tahap 2–3 dan Jalur B terlebih dulu; **inti (F0–F6) tidak boleh dipotong**.
