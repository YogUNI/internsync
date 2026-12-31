# Blueprint & Pelacak Eksekusi — Panel Admin Internal Tim INTERNSYNC (`/admin`)

> **Dokumen ini adalah sumber kebenaran tunggal (Single Source of Truth)** lintas 5 lapisan: **Keamanan & Otorisasi**, **Database & SQL RPC**, **Backend API & Engine Wiring**, **Desain UI/UX & Layout Frontend (Desktop 1440px + Mobile 390px)**, serta **Matriks Pengujian & Eksekusi Bertahap**.
> **ADR Terkait:** [0019-panel-admin-internal-tim-zero-pii.md](./adr/0019-panel-admin-internal-tim-zero-pii.md)
> **Status:** Selesai 100% (10/10 Substep · Terverifikasi Live Chrome 1440px & 390px · Lanjut pematangan produksi di `docs/23-admin-production-ops.md`).

---

## 1. Visi, Ruang Lingkup & Batasan Mutlak

### 1.1 Tujuan
Menyediakan **Pusat Kendali Operasional khusus Tim Inti INTERNSYNC** (bukan pihak kampus/fakultas) di rute `/admin` yang **100% terhubung ke data nyata** di Supabase Postgres, runtime FastAPI, dan laporan ilmiah `eval/reports/` untuk:
1. Memantau kesehatan sistem, kuota biaya LLM harian, dan corong adopsi fitur secara agregat.
2. Mengelola katalog **Eksplor Magang** (`public.opportunity_feed`) langsung dari UI tanpa SQL manual, dilengkapi asisten draf **"Isi otomatis dari teks/tautan loker"** memakai engine ekstraksi INTERNSYNC.
3. Memantau kualitas AI dari data lapangan (tren biaya & token 14 hari, latensi ekstraksi `avg`/`p95`, rasio galat, peta koreksi 17 bidang, statistik Ruang Latihan, dan kartu benchmark Golden Set).
4. Menindaklanjuti masukan jempol naik/turun (`public.feedback`) secara anonim serta mengekspor rekap CSV aman untuk evaluasi PKM-KI.
5. Memantau kesehatan antrean pengingat email (`public.reminders`), cache pencarian (`public.opportunity_search_cache`), dan jejak aktivitas admin (`public.audit_logs`).

### 1.2 Batasan Mutlak (Tidak Boleh Dilanggar)
1. **Keputusan D2 (`docs/00-ringkasan-proyek.md`):** Tidak ada peran admin kampus, dosen, prodi, atau fakultas. Mahasiswa tetap satu-satunya aktor produk; `/admin` murni perkakas operasional tim internal INTERNSYNC.
2. **Aturan Emas (`AGENTS.md` & `.agents/rules/00-golden-rules.md`):**
   - **Zero-PII Mutlak (Rule #3 & UU PDP):** Tidak ada satu pun endpoint `/v1/admin/*` yang boleh membaca atau mengembalikan data dari `profiles`, `practice_turns`, `consents`, bucket `posters`, email/nama/NIM mahasiswa, `user_id` mahasiswa, `postings.source_text`, `applications.notes`, atau `eligibility_runs.profile_snapshot`.
   - **Kelayakan tetap deterministik (Rule #1)** dan **tanpa scraping ilegal (Rule #4 / ADR 0016)**.
   - **Klaim performa jujur dari Golden Set (Rule #5):** Kartu benchmark di `/admin/ai` membaca langsung JSON hasil evaluasi aktual di `eval/reports/`, bukan angka karangan.
   - **Nol dependensi baru (Rule #6):** Tidak menambah library chart, tabel, atau CSV di `package.json` maupun `pyproject.toml`. Semua chart memakai SVG ringan bertoken; ekspor CSV ditulis dengan helper murni + sanitasi *CSV formula injection*.
   - **Zero-Secret Leak:** Status runtime hanya mengembalikan boolean/count (mis. `llm_key_count: 3`) dan nama model — **dilarang keras** mengirim atau mencetak API key, JWT secret, maupun isi `.env`.
3. **Design System & UX Writing (`docs/06-ui-ux-desain.md`, `design/tokens.css`, `ux-writing-id`):**
   - Hanya memakai token resmi `design/tokens.css`. **Nol hex hardcoded** (`pnpm --filter web check:tokens` wajib lulus).
   - **Dilarang:** glassmorphism (`backdrop-blur`), gradien ungu, emoji sebagai ikon UI, teks klise (*"powered by AI/seamless/magic"*), dan karakter em-dash (`—`) di salinan UI.
   - Target sentuh `>= 44px` (`min-h-11` / `size-11`), fokus terlihat `--focus`, status selalu **ikon + teks + warna**, hormati `prefers-reduced-motion`, dan `overflowX === 0` di `1440px` maupun `390px`.

---

## 2. Arsitektur Keamanan, Otorisasi & Pagar Zero-PII

### 2.1 Sumber Kebenaran Role: `app_metadata.role = "admin"`
- Disimpan **eksklusif** di kolom `raw_app_meta_data` Supabase Auth (`auth.users`).
- `app_metadata` bersifat **read-only** dari client SDK (`anon` / `authenticated`) dan hanya bisa dimodifikasi di sisi server via `SUPABASE_SERVICE_ROLE_KEY` (GoTrue Admin API) atau SQL Postgres.
- Klaim `app_metadata` tertanam otomatis di dalam JWT akses yang ditandatangani (ES256 JWKS / HS256).

### 2.2 Pertahanan 4 Lapis (Defense-in-Depth)
1. **Lapisan 1 — Next.js Server Layout Guard (`apps/web/app/admin/layout.tsx`):**
   - Memanggil `await connection()` dan `supabase.auth.getUser()` di Server Component.
   - Belum login → `redirect("/masuk?next=/admin")`.
   - Sudah login tetapi `user.app_metadata?.role !== "admin"` → `redirect("/beranda")` (tidak merender satu byte pun markup panel admin).
2. **Lapisan 2 — Sidebar Conditional Entry (`app-workspace-shell.tsx`):**
   - `apps/web/app/(app)/layout.tsx` meneruskan `isAdmin={isAdminUser(user)}` ke `AppWorkspaceShell`.
   - Mahasiswa biasa **tidak melihat** tautan `/admin` di sidebar maupun mobile drawer.
3. **Lapisan 3 — FastAPI `require_admin_user` (`apps/api/app/deps.py`):**
   - `Principal.is_admin`: bernilai `True` hanya jika `kind == "user"` dan `isinstance(claims.get("app_metadata"), dict)` dan `claims["app_metadata"].get("role") == "admin"`.
   - `require_admin_user(principal: CurrentUser) -> Principal`:
     - Tanpa token / token tidak valid → `401 Unauthorized`
     - Guest ticket atau akun mahasiswa biasa → `403 Forbidden` (`ProblemError(403, "forbidden", "Forbidden", "Akses khusus admin tim INTERNSYNC.")`)
   - Seluruh rute di `apps/api/app/routers/admin.py` menyuntikkan `AdminUser = Annotated[Principal, Depends(require_admin_user)]`.
4. **Lapisan 4 — Sanitasi Zero-PII & Automated Leak Guard:**
   - Catatan `feedback.note` selalu melewati `redact_pii()` sebelum dikirim ke frontend (menghapus email/nomor HP jika mahasiswa tidak sengaja menulisnya).
   - Pesan `reminders.error` dibersihkan dengan `redact_pii()` + dipotong maksimal `160` karakter.
   - Unit test `test_admin_zero_pii_contract()` memindai secara rekursif **seluruh** respons JSON `/v1/admin/*` dan langsung gagal jika menemukan key sensitif: `email`, `user_id`, `display_name`, `university_name`, `program_name`, `gpa`, `source_text`, `profile_snapshot`, `notes`, `api_key`, `service_role`, `jwt_secret`.

### 2.3 Matriks Allowlist vs Denylist Data
| Tabel / Sumber | Status di `/admin` | Data yang Boleh Diambil | Data yang Dilarang Keras |
| :--- | :--- | :--- | :--- |
| `public.opportunity_feed` | **Read + Write (CRUD)** | Semua kolom katalog publik | — (0 PII) |
| `public.opportunity_search_cache` | **Read (agregat) + Purge** | Hitungan aktif/kedaluwarsa, hapus baris kedaluwarsa | — (0 PII) |
| `public.llm_usage` | **Read (agregat SQL RPC)** | Tren harian, breakdown `kind` & `model`, `cost_usd`, token | `user_id` |
| `public.extractions` | **Read (agregat SQL RPC)** | Hitungan total/7d, `avg`/`p95` `latency_ms`, `source_type`, `status`, `error_code` | `user_id`, `result`, `source_ref` |
| `public.extraction_corrections` | **Read (agregat SQL RPC)** | Frekuensi nama `field` terkoreksi | `user_id`, `old_value`, `new_value` |
| `public.postings` | **Read (hitung SQL RPC)** | `COUNT(*)` total & 7d, distribusi `job_type` | `user_id`, `source_text`, `requirements` |
| `public.applications` | **Read (agregat SQL RPC)** | `COUNT(*)` per `status` (funnel persiapan) | `user_id`, `notes` |
| `public.eligibility_runs` | **Read (agregat SQL RPC)** | Distribusi `result->>'overall'` | `user_id`, `profile_snapshot` |
| `public.practice_sessions` | **Read (agregat SQL RPC)** | Total, selesai, rata-rata durasi menit, distribusi `scenario` & `style` | `user_id`, `summary` |
| `public.portfolios` | **Read (agregat SQL RPC)** | Total draft vs published, distribusi `template_id` & `accent_theme` | `user_id`, `display_name`, `public_contacts`, `bio` |
| `public.feedback` | **Read (anonim)** | `id`, `target_type`, `helpful`, `redact_pii(note)`, `created_at` | `user_id`, `target_id` |
| `public.reminders` | **Read (agregat SQL RPC)** | Hitungan per `kind` & status, ringkasan error ter-redaksi | `user_id` |
| `public.audit_logs` | **Read + Insert** | `id`, `action`, `meta` (non-PII), `created_at` | `user_id` |
| `public.profiles`, `practice_turns`, `consents`, bucket `posters` | **TERLARANG TOTAL** | *Tidak pernah diakses layanan admin* | Seluruh kolom & objek |

### 2.4 Pengelolaan Akun Admin Tim (CLI Runbook)
- Skrip server-only: `apps/api/scripts/set_admin_role.py`
  - `cd apps/api && uv run python scripts/set_admin_role.py --email yoga@contoh.id --grant`
  - `cd apps/api && uv run python scripts/set_admin_role.py --email yoga@contoh.id --revoke`
  - `cd apps/api && uv run python scripts/set_admin_role.py --list` (hanya menampilkan daftar email ber-role `admin` di terminal lokal, tidak pernah lewat HTTP API).
- Bekerja lewat GoTrue Admin API (`GET /auth/v1/admin/users` + `PUT /auth/v1/admin/users/{id}` dengan `app_metadata: { ...existing, role: "admin" }`), dan otomatis mencatat aksi `admin.role.grant` / `admin.role.revoke` (meta hanya `{"target_role": "admin"}`, tanpa email) ke `audit_logs`.
- **Catatan JWT Refresh:** Setelah `--grant`, anggota tim cukup keluar & masuk ulang (atau refresh sesi) agar klaim `app_metadata.role` langsung masuk ke token akses baru.

---

## 3. Lapisan Database & SQL RPC (`supabase/migrations/`)

### 3.1 Mengapa Memakai Postgres `SECURITY DEFINER` RPC?
PostgREST membatasi kueri `SELECT` bawaan hingga 1.000 baris. Jika agregasi dihitung di Python dengan menarik baris mentah, angka KPI/persentil akan terpotong saat data bertumbuh dan baris mentah berpindah jaringan.

Solusi bersih dan cepat (`< 5 ms`): menambah **1 berkas migrasi SQL** `supabase/migrations/20261231150000_admin_zero_pii_metrics.sql` berisi 3 fungsi agregasi murni yang **dikunci ketat hanya untuk `service_role`** (`REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`):

1. **`public.admin_overview_metrics()` → `jsonb`:**
   - Menghitung KPI ekstraksi (total, 7 hari, confirmed), `postings` (total), `opportunity_feed` (aktif, lewat tenggat `is_active = true and deadline < current_date`, arsip `is_active = false`), `llm_spent_today_usd()` (memakai RPC yang sudah ada pada batas hari UTC), `feedback` (total & helpful), `funnel` 5 tahap (`extractions`, `postings`, `applications` status `applied`/`interview`/`result`, `practice_sessions`, `portfolios` `is_published = true`), `eligibility_distribution` (`eligible`/`needs_review`/`ineligible` + pemetaan label resmi), dan `portfolio_adoption` (`total`, `published`, `draft`, `by_template`).
2. **`public.admin_ai_telemetry(p_days int default 14)` → `jsonb`:**
   - Membatasi `p_days` ke rentang aman `1..90`.
   - Menghasilkan deret tanggal utuh `generate_series(current_date - (p_days - 1), current_date, interval '1 day')` (UTC, cocok dengan `llm_spent_today_usd()`) di-`LEFT JOIN` ke `llm_usage` sehingga hari yang 0 transaksi tetap muncul `0` (grafik tidak bolong!).
   - Menghitung `usage_by_kind`, `usage_by_model`, performa `extractions` (`total_count`, `avg_latency_ms`, `percentile_cont(0.95)` untuk `p95_latency_ms`, `failure_rate_pct`, `by_source_type`, `by_status`, `top_errors` maks 8), ranking `extraction_corrections` per `field`, serta statistik `practice_sessions` (total, selesai, rata-rata durasi menit yang valid `0 < durasi <= 180`, distribusi `scenario` & `style`).
3. **`public.admin_operations_summary()` → `jsonb`:**
   - Menghitung ringkasan `reminders` (`scheduled`: `sent_at is null and error is null`, `sent`: `sent_at is not null`, `failed`: `sent_at is null and error is not null`, breakdown `d7`/`d3`/`d1`, plus 10 error terbaru tanpa `user_id`), serta ringkasan `opportunity_search_cache` (`total_entries`, `active_entries`, `expired_entries`).

> **Fallback untuk Unit Test:** `AdminService` memanggil RPC di atas secara utama, dan memiliki fallback kalkulasi Python deterministik bila test menyuntikkan fake `SupabaseAdmin` in-memory tanpa Postgres hidup.

### 3.2 Penyelarasan Ketat Skema `public.opportunity_feed`
Validasi Pydantic (Backend) dan validasi form (Frontend) wajib 100% cocok dengan `CHECK` constraint di [20261230090000_opportunity_feed_and_cache.sql](file:///c:/Users/Axioo%20Pongo/internsync/supabase/migrations/20261230090000_opportunity_feed_and_cache.sql):
- `domain`: `'teknologi' | 'data' | 'desain' | 'pemasaran' | 'keuangan' | 'sdm' | 'bisnis' | 'hukum' | 'teknik' | 'lainnya'`
- `work_mode`: `'remote' | 'hybrid' | 'onsite' | 'tidak_disebutkan'`
- `program_type`: `'mandiri' | 'wajib_kuliah' | 'program_resmi' | 'tidak_jelas'`
- `source_type`: `'curated' | 'community_optin' | 'google_cse'` (default admin = `'curated'`)
- `min_semester`: `null` atau integer `1..14`
- `min_gpa`: `null` atau desimal `0.00..4.00`
- `duration_months`: `null` atau angka `> 0` (maks `24`)
- `source_url`: `null` atau URL `http://` / `https://` valid (tolak `javascript:` / `data:`)
- `slug`: unik, huruf kecil `a-z0-9-`; bila kosong saat `POST`, auto-generate `slugify(company + "-" + title)` + akhiran pendek bila bentrok.

### 3.3 Taksonomi Aksi `public.audit_logs`
Semua mutasi admin wajib mencatat baris non-PII lewat `admin.record_audit(...)`:
- `admin.opportunity.create` — `meta: { opportunity_id, slug, domain, work_mode }`
- `admin.opportunity.update` — `meta: { opportunity_id, slug, changed_fields: [...] }`
- `admin.opportunity.toggle` — `meta: { opportunity_id, slug, is_active }`
- `admin.opportunity.delete` — `meta: { opportunity_id, slug }`
- `admin.opportunity.archive_expired` — `meta: { archived_count }`
- `admin.cache.purge` — `meta: { deleted_count }`
- `admin.role.grant` / `admin.role.revoke` — `meta: { target_role: "admin" }`

---

## 4. Lapisan Backend API & Engine Wiring (`apps/api`)

Seluruh endpoint berada di `apps/api/app/routers/admin.py` (prefix `/v1/admin`, terdaftar di `apps/api/app/routers/__init__.py`) dan didukung `apps/api/app/admin_service.py` (di-wire di `apps/api/app/main.py` lifespan sebagai `app.state.admin_service`).
- **Error contract:** semua galat mengikuti RFC 7807 `ProblemError` yang sudah berlaku di `apps/api/app/errors.py`.
- **Rate limit:** endpoint baca `/v1/admin/*` memakai rate limit ringan normal (tidak mengurangi kuota LLM mahasiswa); hanya `POST /v1/admin/opportunities/draft-from-text` yang memakai limiter LLM (`settings.llm_hourly_limit`) dan menghormati budget harian LLM.

### 4.1 Kontrak Exact JSON Endpoint `/v1/admin/*`

#### A. `GET /v1/admin/overview`
```json
{
  "generated_at": "2026-12-31T08:00:00Z",
  "kpis": {
    "extractions_total": 42,
    "extractions_7d": 18,
    "postings_total": 29,
    "confirm_rate_pct": 69.0,
    "opportunities_active": 34,
    "opportunities_expired": 2,
    "opportunities_archived": 1,
    "llm_spent_today_usd": 0.0412,
    "llm_budget_daily_usd": 2.0,
    "llm_budget_pct": 2.1,
    "feedback_total": 24,
    "feedback_helpful_pct": 87.5
  },
  "runtime_health": {
    "supabase_ok": true,
    "supabase_latency_ms": 18,
    "ner_onnx_active": true,
    "ner_model_name": "ner_indobert_v2",
    "assistant_onnx_active": true,
    "assistant_model_name": "assistant_tier_c",
    "llm_configured": true,
    "llm_provider": "gemini",
    "llm_extract_model": "gemini-2.5-flash",
    "llm_dialog_model": "gemini-2.5-flash",
    "llm_key_count": 3,
    "email_provider": "resend",
    "google_cse_configured": false
  },
  "funnel": [
    { "stage": "extractions", "label": "Bedah lowongan", "count": 42 },
    { "stage": "postings", "label": "Lowongan disimpan", "count": 29 },
    { "stage": "applied", "label": "Lamaran dikirim / wawancara", "count": 14 },
    { "stage": "practice", "label": "Sesi Ruang Latihan", "count": 11 },
    { "stage": "portfolios", "label": "Portofolio terbit", "count": 6 }
  ],
  "eligibility_distribution": {
    "memenuhi": 12,
    "perlu_dicek": 10,
    "belum_memenuhi": 5,
    "total": 27
  },
  "portfolio_adoption": {
    "total": 10,
    "published": 6,
    "draft": 4,
    "by_template": {
      "editorial-atelier": 4,
      "studio-grid": 3,
      "midnight-craft": 3
    }
  }
}
```

#### B. `/v1/admin/opportunities` (Kurator Katalog)
- `GET /v1/admin/opportunities?status=all|active|expired|archived&domain=&work_mode=&q=&limit=50&offset=0`
  - Response: `{ "items": [OpportunityAdminRow...], "total": 34, "counts": { "all": 35, "active": 32, "expired": 2, "archived": 1 } }`
- `POST /v1/admin/opportunities` → `201 Created` dengan `{ "item": OpportunityAdminRow }`
- `PATCH /v1/admin/opportunities/{id}` → `200 OK` dengan `{ "item": OpportunityAdminRow }`
- `DELETE /v1/admin/opportunities/{id}` → `200 OK` dengan `{ "deleted": true, "id": "..." }`
- `POST /v1/admin/opportunities/archive-expired` → `200 OK` dengan `{ "archived_count": 2 }`
- `POST /v1/admin/opportunities/draft-from-text`
  - Request: `{ "text": "...", "source_url": "https://..." | null }` (atau hanya `source_url` — divalidasi SSRF-safe memakai `fetch_public_url` yang sudah ada di `ExtractionService`!).
  - **Wiring Engine:** Memanggil pipeline ekstraksi `extract_job()` secara stateless (**tidak** menyisipkan baris palsu ke `public.postings` maupun `public.applications`), lalu memetakan `JobRequirements` ke draf form `opportunity_feed`:
    - `position.value` → `title`
    - `company.value` → `company`
    - `work_mode.value` → `work_mode` (`remote`/`hybrid`/`onsite`/`tidak_disebutkan`)
    - `job_type.value` → `program_type`
    - `location.value` → `location` (default `"Indonesia"`)
    - `min_semester.value` → `min_semester`
    - `min_gpa.value` → `min_gpa`
    - `duration_months.value` → `duration_months`
    - `majors.value` → `majors`
    - `required_skills.value` + `preferred_skills.value` → `skills` (dedup, maks 12)
    - `required_documents.value` → `required_documents` (default `["cv"]`)
    - `deadline.value` → `deadline` (format `YYYY-MM-DD` atau `null`)
    - Inferensi deterministik `domain` dari kata kunci `title` + `majors` + `skills` (mis. `backend/frontend/software` → `teknologi`, `data/ml/analyst` → `data`, `ui/ux/desain` → `desain`, dst., default `lainnya`).
  - Response: `{ "draft": OpportunityDraft, "pipeline_version": "...", "warnings": [...] }`

#### C. `GET /v1/admin/ai-telemetry?days=14`
- Memuat agregat SQL RPC `admin_ai_telemetry(days)` + **Golden Set Loader** (`_load_golden_benchmarks()`):
  - `eval/reports/ner-indobert-v2.json` → `core_f1_macro`, `overall_f1_macro`, `hallucination_rate`, `false_fill_rate`, `latency_p50_ms`, `latency_p95_ms`, `example_count`, `generated_at`.
  - `eval/reports/assistant-tier-c-v2-model-card.json` → `held_out_test_metrics.intent_accuracy`, `intent_macro_f1`, `slot_f1`, `oos_false_trigger_rate`, `ece`, `latency_p50_ms`, `total`, `generated_at`.
  - `eval/reports/rag-bm25-baseline.json` → `recall_at_1`, `recall_at_3`, `mrr_at_3`, `latency_p95_ms`, `kb_chunk_count`, `total_queries`, `generated_at`.
  - Semua dibaca fail-safe (jika file belum ada di container produksi, field-nya `null`, tidak pernah melempar `500`).

#### D. `GET /v1/admin/feedback?target_type=all|assistant|extraction|eligibility|practice&helpful=all|true|false&limit=50&offset=0`
- Response:
  ```json
  {
    "summary": {
      "total": 24,
      "helpful": 21,
      "unhelpful": 3,
      "helpful_pct": 87.5,
      "by_target": {
        "assistant": { "total": 12, "helpful": 11, "unhelpful": 1, "helpful_pct": 91.7 },
        "extraction": { "total": 6, "helpful": 5, "unhelpful": 1, "helpful_pct": 83.3 },
        "eligibility": { "total": 4, "helpful": 4, "unhelpful": 0, "helpful_pct": 100.0 },
        "practice": { "total": 2, "helpful": 1, "unhelpful": 1, "helpful_pct": 50.0 }
      }
    },
    "items": [
      {
        "id": "...",
        "target_type": "assistant",
        "helpful": false,
        "note": "Contoh catatan anonim yang sudah melewati redact_pii",
        "created_at": "2026-12-31T06:12:00Z"
      }
    ],
    "total": 24
  }
  ```

#### E. `GET /v1/admin/operations` & `POST /v1/admin/operations/purge-cache`
- `GET /v1/admin/operations`:
  - `reminders`: `{ scheduled, sent, failed, by_kind: { d7, d3, d1 }, recent_errors: [{ kind, send_on, error }] }`
  - `search_cache`: `{ total_entries, active_entries, expired_entries }`
  - `audit_logs`: 50 entri terbaru `[ { id, action, meta, created_at } ]`
- `POST /v1/admin/operations/purge-cache`: menghapus baris `opportunity_search_cache` yang `expires_at < now()`, mencatat `admin.cache.purge` ke `audit_logs`, dan mengembalikan `{ "deleted_count": N }`.

---

## 5. Sistem Desain UI/UX & Wireframe Layout (`apps/web/app/admin/`)

### 5.1 Identitas Visual *"Pusat Kendali Editorial (Operate Mode)"*
- **Shell Viewport-Locked:** Menggunakan kerangka `relative flex min-h-dvh w-full bg-cloud/35 lg:h-dvh lg:overflow-hidden` (sudah kebal bug `.sr-only`!) dengan Sidebar Deep Navy (`w-[256px]` collapsible ke `78px`) dan panel scroll kanan `relative flex-1 lg:overflow-y-auto`.
- **Header Ringkas di Atas Konten Admin (tanpa duplikasi top bar berat):**
  - Kiri: Judul halaman (`font-head text-2xl font-bold text-navy`) + deskripsi 1 kalimat (`text-sm text-ink-muted`).
  - Kanan: Lencana permanen **`Mode Zero-PII Aktif`** (`border-ok/30 bg-ok-bg text-ok`, ikon `ShieldCheck`) + tombol **"Muat ulang"** (`min-h-11`, ikon `RefreshCw`).
- **Sidebar Khusus Admin (`AdminShell`):**
  - Badge kecil di bawah logo: `PUSAT TIM` (`bg-navy-2 text-sky font-mono text-[11px]`).
  - 5 tautan navigasi:
    1. `/admin` — **Ikhtisar** (`Activity`)
    2. `/admin/lowongan` — **Kurator Lowongan** (`BriefcaseBusiness`)
    3. `/admin/ai` — **Telemetri AI** (`Cpu`)
    4. `/admin/umpan-balik` — **Umpan Balik** (`MessageSquareHeart`)
    5. `/admin/operasi` — **Operasi & Audit** (`ClipboardList`)
  - Tombol bawah: **"Ke Ruang Mahasiswa"** (`/beranda`, ikon `ArrowLeft`) + kartu akun admin (keluar).
- **Integrasi dari Ruang Kerja Mahasiswa (`AppWorkspaceShell`):**
  - Hanya jika `isAdmin === true`, tampilkan tombol halus **"Pusat Tim"** (`/admin`, ikon `Shield`) tepat di atas tombol `"Panduan alur"` pada bagian bawah sidebar ruang kerja mahasiswa.

### 5.2 Wireframe Layout 5 Halaman (Desktop `1440px` & Mobile `390px`)

#### 1) `/admin` — Ikhtisar & Kesehatan Sistem
```text
Desktop (1440px):
+-------------------------------------------------------------------------+
| [Ikhtisar Operasional]                        [ShieldCheck Zero-PII] [↻]|
+-------------------------------------------------------------------------+
| [KPI 1: Bedah 7d] [KPI 2: Loker Aktif] [KPI 3: Budget LLM] [KPI 4: OK%] |  <- grid-cols-1 sm:grid-cols-2 xl:grid-cols-4
+-------------------------------------------------------------------------+
| Status Engine Live (horizontal strip, 5 pill status: DB, NER, Asst, LLM, Email) |
+-------------------------------------------------------------------------+
| Corong Aktivitas Mahasiswa (7 cols)    | Distribusi Kelayakan (5 cols)  |  <- grid-cols-1 lg:grid-cols-12
| [Bar 1..5 horizontal + tabular-nums]   | [Memenuhi / Perlu dicek / ...] |
|                                        | Adopsi Portofolio (template)   |
+-------------------------------------------------------------------------+
Mobile (390px): semua kolom stack 1 kolom penuh, status engine wrap 2 kolom, overflowX = 0.
```

#### 2) `/admin/lowongan` — Kurator Katalog Eksplor Magang
```text
Desktop (1440px):
+-------------------------------------------------------------------------+
| [Kurator Eksplor Magang]          [Arsipkan Lewat Tenggat] [+ Tambah]   |
+-------------------------------------------------------------------------+
| Tab Status: Semua(35) | Aktif(32) | Lewat Tenggat(2) | Diarsipkan(1)    |
| Filter: [Cari judul/perusahaan...] [Bidang ▾] [Mode Kerja ▾]            |
+-------------------------------------------------------------------------+
| Tabel Kurasi (Desktop >= md):                                           |
| Posisi & Perusahaan | Bidang & Mode | Syarat Ringkas | Tenggat | Aksi   |
| (Edit · Arsip/Aktifkan · Link Sumber · Hapus dengan konfirmasi)         |
+-------------------------------------------------------------------------+
Mobile (390px): tabel otomatis berubah menjadi daftar kartu bertumpuk (hidden md:block / md:hidden) agar overflowX = 0 dan tombol aksi >= 44px.

Sheet / Dialog Editor Lowongan (`OpportunityFormSheet`):
- Bagian Atas (Accordion): "Isi otomatis dari teks atau tautan loker"
  [Textarea teks loker / input URL] + [Tombol: Baca otomatis dengan Engine]
- Bagian Form Terstruktur (2 kolom di sm+):
  Judul*, Perusahaan*, Bidang*, Mode Kerja*, Jenis Program*, Lokasi*,
  Tenggat, Min Semester (1-14), Min IPK (0-4), Durasi (bulan),
  Jurusan (chip input), Keterampilan (chip input), Dokumen Wajib (checkbox),
  Platform Sumber*, Tautan Resmi, Deskripsi*, Toggle Aktif.
```

#### 3) `/admin/ai` — Telemetri AI, Biaya & Peta Akurasi
```text
Desktop (1440px):
+-------------------------------------------------------------------------+
| [Telemetri AI & Akurasi]            [7 hari | 14 hari | 30 hari] [↻]    |
+-------------------------------------------------------------------------+
| Grafik Batang SVG 14 Hari (8 cols)       | Breakdown Fitur AI (4 cols)  |
| Toggle: [Biaya USD] [Permintaan]         | extract · dialog · guide ·   |
| (hover/focus tooltip tanggal + nilai)    | rubric (calls, tokens, USD)  |
+-------------------------------------------------------------------------+
| Peta Koreksi 17 Bidang (6 cols)          | Performa Ekstraksi & Latihan |
| Ranking field paling sering diedit user  | avg/p95 ms, text/url/image,  |
| (bar horizontal + jumlah & persen)       | top error_code, sesi 3D      |
+-------------------------------------------------------------------------+
| Benchmark Ilmiah Golden Set (3 kartu sejajar: NER v2 · Asst Tier C · RAG)|
+-------------------------------------------------------------------------+
```

#### 4) `/admin/umpan-balik` — Suara Pengguna & Evaluasi Produk
```text
Desktop (1440px):
+-------------------------------------------------------------------------+
| [Umpan Balik Anonim]                                [Ekspor CSV Anonim] |
+-------------------------------------------------------------------------+
| [Asisten %] [Bedah Lowongan %] [Kelayakan %] [Ruang Latihan %]          |
+-------------------------------------------------------------------------+
| Filter: [Semua | Perlu Tindak Lanjut (👎) | Membantu (👍)] [Fitur ▾]    |
+-------------------------------------------------------------------------+
| Daftar Masukan Anonim (kartu bersih: badge fitur, status ikon+teks,     |
| catatan ter-redaksi PII, timestamp relatif + lokal)                     |
+-------------------------------------------------------------------------+
```
- **Keamanan Ekspor CSV:** memakai UTF-8 BOM (`\uFEFF`) agar rapi dibuka di Excel Indonesia, dan setiap sel teks yang diawali `=`, `+`, `-`, `@`, `\t`, `\r` di-prefix tanda kutip tunggal `'` untuk mencegah *CSV formula injection*.

#### 5) `/admin/operasi` — Pengingat Email, Cache & Audit Log Tim
```text
Desktop (1440px):
+-------------------------------------------------------------------------+
| [Operasi & Jejak Audit]                                            [↻]  |
+-------------------------------------------------------------------------+
| Kesehatan Pengingat Email (7 cols)     | Cache Pencarian (5 cols)       |
| Terjadwal · Terkirim · Gagal + H-7/3/1 | Total · Aktif · Kedaluwarsa    |
| Daftar galat terbaru (non-PII)         | [Bersihkan Cache Kedaluwarsa]  |
+-------------------------------------------------------------------------+
| Jejak Audit Tim (50 aksi terbaru, filter kategori aksi, timestamp lokal)|
+-------------------------------------------------------------------------+
```

### 5.3 Matriks Status Interaktif Wajib di Setiap Halaman
- **Loading:** Skeleton berbentuk kartu/baris (warna `bg-cloud/80 animate-pulse motion-reduce:animate-none`), tanpa spinner liar.
- **Empty State:** Teks bahasa Indonesia jujur (mis. *"Belum ada umpan balik pada filter ini."*), tanpa angka palsu.
- **Error State:** Banner bertoken `border-danger/30 bg-danger-bg text-danger` + tombol **"Coba lagi"** (`min-h-11`).
- **Aksi Destruktif / Massal:** Dialog konfirmasi eksplisit (hapus lowongan, arsipkan semua lewat tenggat, bersihkan cache) sebelum mengeksekusi mutasi + umpan balik `useToast()`.
- **Cache & Refresh:** Memakai TanStack Query (`useQuery` / `useMutation`) yang sudah terpasang di `Providers` sehingga mutasi langsung meng-invalidate cache terkait secara rapi.

---

## 6. Peta Eksekusi Bertahap (4 Step · 10 Substep)

> Setiap substep dikerjakan satu per satu, diverifikasi penuh, lalu checklist dan tabel Log Eksekusi di bawah diperbarui sebelum lanjut ke substep berikutnya.

### Step 1 — Migrasi SQL RPC Zero-PII, Otorisasi Admin, CLI & `/v1/admin/overview`
- [x] **Substep 1A — Migrasi SQL RPC + Otorisasi `Principal.is_admin` + CLI `set_admin_role.py`:**
  - File target: `supabase/migrations/20261231150000_admin_zero_pii_metrics.sql`, `apps/api/app/deps.py`, `apps/api/app/db.py`, `apps/api/scripts/set_admin_role.py`.
  - DoD: 3 fungsi RPC Postgres terkunci `service_role`-only; `Principal.is_admin` & `require_admin_user` (`401`/`403`/`200`); skrip CLI bisa `--grant`, `--revoke`, `--list` + catat `audit_logs`.
- [x] **Substep 1B — Service & Router `/v1/admin/overview` + Unit Test Keamanan & Zero-PII:**
  - File target: `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/app/routers/__init__.py`, `apps/api/app/main.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: `/v1/admin/overview` mengembalikan KPI nyata, `runtime_health`, `funnel`, `eligibility_distribution`, `portfolio_adoption`; unit test membuktikan `401` (tanpa token), `403` (mahasiswa biasa & guest), `200` (admin), dan **0 field PII / secret**.

### Step 2 — API Kurator Lowongan, Telemetri AI, Umpan Balik & Operasi
- [x] **Substep 2A — CRUD `/v1/admin/opportunities` + `draft-from-text` + `archive-expired`:**
  - File target: `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: Validasi Pydantic 100% sesuai `CHECK` constraint DB, slug unik, SSRF-safe `draft-from-text` memakai `ExtractionService` tanpa membuat baris `postings`, mutasi tercatat di `audit_logs`, seluruh test lulus.
- [x] **Substep 2B — Endpoints `/v1/admin/ai-telemetry`, `/v1/admin/feedback`, & `/v1/admin/operations`:**
  - File target: `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: Tren 14 hari lengkap tanpa tanggal bolong, `p95` latensi, peta koreksi 17 bidang, loader aman `eval/reports/*.json`, redaksi PII `feedback.note` & `reminders.error`, `purge-cache`, lulus `ruff`, `mypy`, `pytest` + Zero-PII recursive leak scanner di semua endpoint.

### Step 3 — Shell `/admin`, Client API & 5 Halaman UI Editorial
- [x] **Substep 3A — Server Guard `/admin/layout.tsx`, `AdminShell`, Sidebar Link & Client API:**
  - File target: `apps/web/lib/auth/admin.ts`, `apps/web/lib/api/admin.ts`, `apps/web/app/admin/layout.tsx`, `apps/web/app/admin/_components/admin-shell.tsx`, `apps/web/app/(app)/layout.tsx`, `apps/web/app/(app)/_components/app-workspace-shell.tsx`.
  - DoD: Non-admin ditolak di server layout; tautan "Pusat Tim" di sidebar mahasiswa hanya muncul jika `isAdmin === true`; shell `/admin` viewport-locked (`relative ... lg:h-dvh lg:overflow-hidden`) dengan lencana **"Mode Zero-PII Aktif"**.
- [x] **Substep 3B — Halaman `/admin` (Ikhtisar) & Komponen Grafik SVG Ringan:**
  - File target: `apps/web/app/admin/page.tsx`, `apps/web/app/admin/_components/admin-overview-client.tsx`, `apps/web/app/admin/_components/admin-charts.tsx`.
  - DoD: 4 kartu KPI nyata, status engine live, corong aktivitas, distribusi kelayakan, dan adopsi portofolio tampil bersih di `1440px` & `390px`.
- [x] **Substep 3C — Halaman `/admin/lowongan` (Kurator + Isi Otomatis dari Teks/Link):**
  - File target: `apps/web/app/admin/lowongan/page.tsx`, `apps/web/app/admin/lowongan/_components/opportunities-curator-client.tsx`, `apps/web/app/admin/lowongan/_components/opportunity-form-sheet.tsx`.
  - DoD: Filter status/domain/cari, tabel desktop + kartu mobile, form CRUD lengkap + panel *"Isi otomatis dari teks/link loker"*, konfirmasi hapus & arsip massal, perubahan langsung muncul di `/lowongan`.
- [x] **Substep 3D — Halaman `/admin/ai`, `/admin/umpan-balik` (CSV Aman) & `/admin/operasi`:**
  - File target: `apps/web/app/admin/ai/page.tsx`, `apps/web/app/admin/ai/_components/ai-telemetry-client.tsx`, `apps/web/app/admin/umpan-balik/page.tsx`, `apps/web/app/admin/umpan-balik/_components/feedback-client.tsx`, `apps/web/app/admin/operasi/page.tsx`, `apps/web/app/admin/operasi/_components/operations-client.tsx`.
  - DoD: SVG bar chart 14 hari dengan tooltip aksesibel, peta koreksi 17 bidang, kartu benchmark Golden Set, ekspor CSV aman anti-formula-injection, monitor pengingat, purge cache, dan kronologi log audit.

### Step 4 — Matriks Tes Otomatis, QA Live Browser & Penutupan Dokumentasi
- [x] **Substep 4A — Suite Tes Frontend (`vitest`) & Gerbang Kualitas Global:**
  - File target: `apps/web/lib/api/admin.test.ts`, `apps/web/app/admin/_components/admin-shell.test.tsx`.
  - DoD: `packages/ai` & `apps/api` (`ruff`, `mypy`, `pytest`), `apps/web` (`check:tokens`, `lint`, `typecheck`, `vitest`, `next build`) 100% hijau.
- [x] **Substep 4B — Uji Live Browser (Admin vs Non-Admin) & Pembaruan Dokumen:**
  - Verifikasi langsung di Chrome (`1440×900` & `390×844`, `overflowX === 0`):
    1. Akun mahasiswa biasa tidak melihat tombol "Pusat Tim" & otomatis dialihkan saat membuka `/admin`.
    2. Akun admin tim melihat seluruh 5 halaman dengan data riil, berhasil uji auto-draft engine + filter + modal, dan tidak ada 1 pun data pribadi mahasiswa tampil.
  - Perbarui `CHANGELOG.md` dan status `docs/adr/0019-panel-admin-internal-tim-zero-pii.md` menjadi **Diterima & Diimplementasikan**.

---

## 7. Log Eksekusi

| Step / Substep | Status | Tanggal | Ringkasan Bukti & Verifikasi |
| :--- | :--- | :--- | :--- |
| Blueprint Lengkap & ADR 0019 | Selesai | 2026-12-31 | Audit skema SQL, `db.py`, `deps.py`, `llm_spent_today_usd()`, & `eval/reports/*.json`; menyusun `docs/21-admin-internal-tim.md` lintas 5 lapisan + `docs/adr/0019-panel-admin-internal-tim-zero-pii.md` |
| 1A — SQL RPC, `is_admin` & CLI | Selesai | 2026-12-31 | Migrasi `20261231150000_admin_zero_pii_metrics.sql` (3 RPC `SECURITY DEFINER` `service_role`-only, diterapkan & diverifikasi langsung di Supabase DB), `Principal.is_admin` & `require_admin_user` di `deps.py`, GoTrue Admin helper di `db.py`, & CLI `apps/api/scripts/set_admin_role.py` (`--grant`/`--revoke`/`--list`) |
| 1B — `/v1/admin/overview` & Zero-PII | Selesai | 2026-12-31 | `AdminService` + `GET /v1/admin/overview` terpasang di `main.py` & `routers/__init__.py`, plus `test_admin_api.py` (uji `401`, `403` termasuk spoof `user_metadata`, `200`, & pemindai rekursif Zero-PII/Zero-Secret); `ruff`, `mypy`, & full `apps/api` pytest lulus |
| 2A — `/v1/admin/opportunities` + Draft | Selesai | 2026-12-31 | Skema Pydantic ketat `schemas/admin.py` (cek URL/GPA/semester/domain), CRUD lengkap + `archive-expired` + stateless `draft-from-text` (wiring `ExtractionService` `save=False` + inferensi domain) & pencatatan otomatis `audit_logs` |
| 2B — AI Telemetry, Feedback & Ops | Selesai | 2026-12-31 | `GET /v1/admin/ai-telemetry` (SQL RPC + loader `eval/reports/*.json`), `GET /v1/admin/feedback` (`redact_pii` pada `note`), `GET /v1/admin/operations` (`redact_pii` pada `reminders.error` + 50 `audit_logs`), & `POST /v1/admin/operations/purge-cache`; `ruff=0`, `mypy` (47 file)=0, `test_admin_api.py` 10/10 & full `apps/api` `213 passed` + Zero-PII scanner lulus |
| 3A — Guard, `AdminShell` & API Web | Selesai | 2026-12-31 | `lib/auth/admin.ts`, `lib/api/admin.ts` (10 endpoint + ekspor CSV aman BOM anti-formula-injection), `app/admin/layout.tsx` (server guard redirect non-admin ke `/beranda`), `AdminShell` viewport-locked + badge `Mode Zero-PII Aktif`, dan tautan kondisional `Pusat Tim` di `AppWorkspaceShell` |
| 3B — Halaman `/admin` Ikhtisar & SVG | Selesai | 2026-12-31 | `admin-charts.tsx` (SVG bertoken 0 dependensi baru), `admin-overview-client.tsx` (4 KPI, 5 status engine live, corong aktivitas, distribusi kelayakan, adopsi portofolio) & `app/admin/page.tsx` |
| 3C — Halaman `/admin/lowongan` | Selesai | 2026-12-31 | `opportunities-curator-client.tsx` (tab status, filter bidang/mode/cari, tabel desktop + kartu mobile, dialog konfirmasi hapus & arsip massal) + `opportunity-form-sheet.tsx` (*Isi otomatis dari teks atau tautan loker* via stateless engine) |
| 3D — Halaman AI, Feedback & Operasi | Selesai | 2026-12-31 | `/admin/ai` (SVG 7/14/30 hari, peta koreksi 17 bidang, benchmark Golden Set), `/admin/umpan-balik` (filter sentimen/fitur + ekspor CSV aman), `/admin/operasi` (pengingat email, purge cache, 50 audit log); `check:tokens=OK`, `eslint=0`, `tsc=0`, `next build` 28/28 rute & `vitest` 67/67 (327 passed) |
| 4A — Suite Tes & Build | Selesai | 2026-12-31 | `lib/api/admin.test.ts` (6 tes), `admin-shell.test.tsx` (2 tes), & `auth/callback/route.test.ts` (4 tes); `packages/ai` 458 passed, `apps/api` 213 passed (`test_admin_api.py` 10/10), `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 69/69 (336 passed), `next build` 28/28 rute |
| 4B — QA Live Browser & Docs | Selesai | 2026-12-31 | Uji live Chrome `1440×900` & `390×844` (non-admin diblokir & redirect ke `/beranda`; admin `admin@internsync.id` 100% HTTP 200 di seluruh 5 halaman, 0 console/hydration error, 0 DevTools warning, 0 PII, 0 overflowX); `ADR 0019` & `CHANGELOG.md` diperbarui |
