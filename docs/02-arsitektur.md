# 02 — Arsitektur dan Tech Stack

## 1. Prinsip
1. **Supabase-first hybrid.** Operasi data sederhana (profil, papan, tugas) langsung dari browser ke Supabase di bawah RLS. Logika engine (ekstraksi, kelayakan, pembangkit tugas, sesi latihan) lewat FastAPI.
2. **Satu monorepo, monolit modular.** Bukan microservices. Paket AI (`packages/ai`) dapat dipisah nanti.
3. **Deterministik untuk keputusan, AI untuk membaca.** Lihat aturan emas di `AGENTS.md`.
4. **Degradasi anggun.** Jika AI gagal, formulir manual tetap bisa dipakai.
5. **Terukur.** Setiap versi pipeline punya laporan evaluasi.

## 2. Komponen
| Komponen | Tanggung jawab |
|---|---|
| `apps/web` (Next.js) | UI, SSR halaman publik, klien Supabase (auth, CRUD), klien API (engine), PWA |
| Supabase | Auth (email magic link, opsional Google), Postgres, Storage (poster sementara), RLS, pg_cron |
| `apps/api` (FastAPI) | Verifikasi JWT Supabase, ekstraksi, kelayakan, pembangkit tugas, sesi latihan, endpoint internal cron, pencatatan biaya |
| `packages/ai` | Pra-pemrosesan, Tier 1 aturan, Tier 2 NER, Tier 3 LLM, OCR, embedding, normalizer, evaluasi |
| `ml/` | Skrip pelatihan NER, notebook, ekspor model. Tidak masuk image produksi |
| Layanan luar | Penyedia LLM, layanan email, Sentry |

## 3. Pembagian jalur data
| Aksi | Jalur |
|---|---|
| Login, daftar, sesi | Browser → Supabase Auth |
| Baca/tulis profil, aplikasi, tugas, consent | Browser → Supabase (RLS: `user_id = auth.uid()`) |
| Ekstraksi lowongan, kelayakan, rencana tugas | Browser → FastAPI (Bearer JWT) → Supabase (service role, sisi server saja) |
| Sesi latihan | Browser → FastAPI (SSE/WebSocket) |
| Pengingat | pg_cron → `POST /internal/cron/reminders` (header rahasia) → email |
**Aturan:** service role key hanya ada di server FastAPI. Tidak pernah di browser.

## 4. Tech stack dan alasan
### Frontend
| Pilihan | Alasan | Alternatif ditolak |
|---|---|---|
| Next.js (App Router) + TypeScript strict | Standar industri, SSR/PWA, ekosistem besar, agen paling fasih | CRA/Vite SPA (SEO dan routing lebih manual) |
| Tailwind CSS v4 + token dari `design/tokens.css` (dipetakan lewat `@theme inline` di `app/globals.css`) | Cepat, konsisten, token jadi satu sumber | CSS-in-JS (lebih berat) |
| shadcn/ui (Radix) | Komponen aksesibel dan dapat dimodifikasi penuh | Library UI tertutup |
| Lucide icons | Set ikon konsisten, tanpa emoji | Emoji sebagai ikon |
| TanStack Query | Cache dan status permintaan engine | Redux (berlebihan) |
| React Hook Form + Zod | Validasi formulir dan skema | Validasi manual |
| supabase-js + @supabase/ssr | Auth dan CRUD terintegrasi | Auth buatan sendiri |
| openapi-typescript | Tipe klien dari OpenAPI FastAPI | Tipe ganda manual |
| Motion (Framer Motion) | Animasi mikro terkontrol, hormati reduced-motion | Animasi CSS berantakan |
| Three.js, @react-three/fiber, @pixiv/three-vrm | Karakter 3D VRM di browser (F7 tahap 2) | Engine game berat |
| Vitest, Testing Library, Playwright, axe-core | Pengujian unit, komponen, e2e, aksesibilitas | — |

### Backend dan AI
| Pilihan | Alasan |
|---|---|
| Python 3.12, FastAPI, Pydantic v2, uvicorn | Kecepatan async, validasi kuat, OpenAPI otomatis, ekosistem AI |
| SQLAlchemy 2 async + asyncpg | Akses Postgres Supabase dari server (gunakan session pooler atau `statement_cache_size=0` bila memakai transaction pooler) |
| uv (manajer paket), ruff, mypy, pytest | Cepat dan standar |
| httpx, tenacity | Klien HTTP dan retry |
| PyJWT[crypto] | Verifikasi JWT Supabase: JWKS (ES256, hosted) atau secret HS256 (lokal) |
| structlog | Log terstruktur tanpa data pribadi |
| `dateparser` | Parsing tanggal Indonesia dan Inggris |
| `rapidfuzz` | Pencocokan alias dan kutipan (fuzzy) |
| `trafilatura`, `beautifulsoup4` | Ekstraksi teks utama dari halaman tautan |
| `lingua-language-detector` (atau langdetect) | Deteksi bahasa Indonesia/Inggris |
| Hugging Face `transformers`, `datasets`, `seqeval` | Fine-tune NER (token classification) |
| `sentence-transformers` | Embedding multibahasa untuk kecocokan keterampilan |
| `onnxruntime` (opsional) | Inferensi NER cepat di CPU |
| Antarmuka `LLMClient` + SDK resmi penyedia | Agnostik penyedia; Pydantic untuk validasi keluaran |
| PaddleOCR / Tesseract / model multimodal | Poster; dipilih lewat uji |
| Instructor atau structured output bawaan penyedia | Keluaran JSON berskema |

### Infrastruktur
| Layer | Default | Catatan |
|---|---|---|
| Database/Auth/Storage | Supabase, region Singapura | Migrasi via Supabase CLI |
| Web | Vercel | Preview per PR |
| API | Fly.io (region `sin`) atau Render (Singapura) | **[PILIH]** Container Docker |
| Email | Resend | Alternatif: Brevo (tier gratis) |
| CI/CD | GitHub Actions | lint, tes, eval smoke, deploy |
| Observabilitas | Sentry + log JSON + `llm_usage` | Batas biaya harian keras |

## 5. Struktur repo
```
internsync/
├─ AGENTS.md  README.md
├─ apps/
│  ├─ web/                 # Next.js
│  │  ├─ app/              # routes: (publik), (app)/beranda, hasil/[id], kelayakan/[id], peta/[id], papan, latihan, akun
│  │  ├─ components/       # ui/ (shadcn), domain/ (FieldCard, EvidenceText, CriterionRow, TaskList, KanbanBoard, AvatarStage)
│  │  ├─ lib/              # supabase/, api/ (generated), format.ts, a11y.ts
│  │  ├─ proxy.ts          # refresh sesi Supabase (Next 16, pengganti middleware.ts)
│  │  └─ app/globals.css   # impor ../../../design/tokens.css + @theme inline (tanpa tailwind.config.ts)
│  └─ api/
│     ├─ app/
│     │  ├─ main.py  deps.py  config.py
│     │  ├─ routers/       # extractions.py postings.py practice.py me.py internal.py
│     │  ├─ services/      # extraction_service.py eligibility_service.py plan_service.py practice_service.py usage_service.py
│     │  └─ db/            # session.py models.py
│     └─ tests/
├─ packages/ai/src/internsync_ai/
│  ├─ preprocess/  tier1_rules/  tier2_ner/  tier3_llm/  ocr/  normalize/  skills/  eligibility/  plan/  eval/
├─ ml/                     # train_ner.py, prepare_data.py, notebooks/
├─ eval/                   # golden/ (pointer), reports/, harness.py
├─ supabase/               # migrations/, seed.sql, config.jsonc
├─ schema/                 # json schema, taxonomy, plan templates
├─ prompts/                # prompt LLM
├─ design/                 # tokens, referensi UI
├─ docs/  docs/adr/
├─ .agents/                # rules, skills, workflows
├─ .github/workflows/
└─ docker-compose.yml  Makefile
```

## 6. Variabel lingkungan
**Web (`apps/web/.env.local`):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (berisi publishable key `sb_publishable_…`; nama variabel dipertahankan), `NEXT_PUBLIC_API_URL`.
**API (`apps/api/.env`):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (berisi secret key `sb_secret_…`), `SUPABASE_JWKS_URL` (verifikasi ES256; berlaku untuk stack lokal dan proyek hosted baru) `SUPABASE_JWT_SECRET` (fallback legacy HS256), `DATABASE_URL`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL_EXTRACT`, `LLM_MODEL_DIALOG`, `LLM_DAILY_BUDGET_USD`, `NER_MODEL_PATH` (opsional), `EMAIL_API_KEY`, `EMAIL_FROM`, `EMAIL_PROVIDER` (`resend` bawaan atau `fake` untuk pengujian lokal), `EMAIL_UNSUBSCRIBE_SECRET` (opsional; fallback ke `CRON_SHARED_SECRET`), `WEB_APP_URL`, `API_PUBLIC_URL`, `CRON_SHARED_SECRET`, `SENTRY_DSN`, `ALLOWED_ORIGINS`, `GUEST_TICKET_SECRET` (kunci HMAC tiket tamu, 32+ byte, ADR 0005).
Sediakan `.env.example` tanpa nilai. Jangan commit rahasia.

## 7. Alur utama (ringkas; diagram di `13`)
**Ekstraksi:** klien → `POST /v1/extractions` → validasi, SSRF-guard, cek cache hash → pipeline (Tier 1 → Tier 2 → Tier 3 bila perlu) → validasi skema dan kutipan → simpan `extractions` → respons → UI lembar bedah.
**Konfirmasi:** koreksi → `POST /v1/extractions/{id}/confirm` → `postings`.
**Kelayakan:** `POST /v1/postings/{id}/eligibility` → API membaca profil (service role) dan posting → engine deterministik → `eligibility_runs`.
**Rencana:** `POST /v1/postings/{id}/plan` → templat + kekurangan + (opsional) panduan → `tasks`.

## 8. Anggaran kinerja
Ekstraksi teks ≤ 10 detik (kasus umum), poster ≤ 30 detik, LCP ≤ 2,5 detik pada 4G menengah, JS awal sekecil mungkin. Cache ekstraksi berdasarkan hash teks. Rate limit per pengguna dan per IP. Batas harian biaya LLM di tabel `llm_usage`; saat tercapai, pipeline hanya Tier 1–2 dan UI memberi pesan jelas.

## 9. Keputusan arsitektur (ADR)
Setiap keputusan penting (penyedia LLM, hosting API, pustaka OCR, model NER) dicatat singkat di `docs/adr/NNNN-judul.md`: konteks, opsi, keputusan, konsekuensi, tanggal.
