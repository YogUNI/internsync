# Rencana Pematangan & Fitur Production Panel Admin Internal Tim INTERNSYNC

**Status:** Selesai 100% (5/5 Step · 10/10 Substep · Terverifikasi Live Chrome `1440×900` & `390×844`)
**Tanggal:** 2026-12-31
**Dokumen Terkait:**
- [docs/21-admin-internal-tim.md](./21-admin-internal-tim.md) (Fondasi Panel Admin v1)
- [docs/adr/0019-panel-admin-internal-tim-zero-pii.md](./adr/0019-panel-admin-internal-tim-zero-pii.md) (Keputusan Arsitektur Zero-PII)
- [.agents/rules/00-golden-rules.md](../.agents/rules/00-golden-rules.md) & [.agents/rules/20-ui-design.md](../.agents/rules/20-ui-design.md)

---

## 1. Tujuan & Aturan Mutlak

Dokumen ini menjadi pelacak tunggal untuk:
1. **Menyelesaikan seluruh 8 temuan bug & polesan UI nyata** dari hasil audit live Chrome (`1440x900` & `390x844`) pada Panel Admin v1, sekaligus menutup gerbang akhir Step 4 di `docs/21-admin-internal-tim.md`.
2. **Menambahkan fitur operasional production** yang benar-benar krusial saat INTERNSYNC digunakan ratusan hingga ribuan mahasiswa setiap hari.

### Aturan Mutlak (Tidak Boleh Dilanggar)
- **Zero-PII Mutlak (ADR 0019):** Seluruh endpoint `/v1/admin/*` dan halaman `/admin/*` dilarang menyentuh `profiles`, `practice_turns`, `consents`, bucket `posters`, `postings.source_text`, `applications.notes`, `eligibility_runs.profile_snapshot`, atau menampilkan email/nama/IPK/CV mahasiswa.
- **Otorisasi Ketat:** Hanya membaca `app_metadata.role === "admin"` (tidak pernah `user_metadata`). Seluruh mutasi admin wajib tercatat ke `audit_logs`.
- **Keamanan Jaringan (SSRF-Safe):** Pemeriksa tautan mati wajib menggunakan proteksi SSRF yang sama (`fetch_url` / validasi host privat, blokir `127.0.0.1`, `169.254.x.x`, `10.x`, `192.168.x`, `172.16-31.x`, IPv6 loopback/link-local, hanya `http`/`https`, timeout ketat `<= 5s`).
- **Sistem Desain (`design/tokens.css` & `ux-writing-id`):** 0 hex hardcoded (`check:tokens` wajib lulus), 0 `backdrop-blur`/glassmorphism, 0 gradien ungu, 0 emoji sebagai ikon UI, 0 em-dash (`—`) pada salinan antarmuka, target sentuh `>= 44px`, hormati `prefers-reduced-motion`.
- **Nol Dependensi Baru:** Tidak menambah paket baru ke `package.json` maupun `pyproject.toml` tanpa ADR baru (Aturan Emas #6).
- **Disiplin Git:** Setiap selesai 1 Step (terverifikasi lint, typecheck, test, dan QA), perbarui checklist + Log Eksekusi di dokumen ini lalu **langsung commit & push rapi ke `origin/main`** (tanpa menyertakan `.env` atau `apps/web/next-env.d.ts`).

---

## 2. Audit Live v1 (Ringkasan Bukti & 8 Temuan yang Harus Dibereskan)

Audit live dilakukan di Chrome (`1440x900` & `390x844`) dengan akun mahasiswa biasa (`yogasiwebdeveloper@gmail.com`) dan akun admin internal (`admin@internsync.id`):
- **Terbukti 100% Data Riil:** Seluruh 10 endpoint `/v1/admin/*` mengembalikan HTTP `200`, `0` error console/hydration, `0` PII mahasiswa, sidebar terkunci `0px` bottom gap, `0` horizontal overflow di Desktop & Mobile.
- **Terbukti Guard Berfungsi:** Non-admin tidak melihat tautan `"Pusat Tim"` dan langsung dialihkan dari `/admin` ke `/beranda`.
- **Temuan Nyata yang Harus Dibereskan di Step 1:**
  1. **[P0 · Visual Bug] `/admin` — Legend `Distribusi Cek Kelayakan` terpotong** menjadi `● Me... 0 (0%)`, `● Pe... 6 (24%)`, `● B... 19 (76%)` di Desktop `1440px` karena `grid-cols-3` terlalu sempit di kolom `lg:col-span-5`.
  2. **[P0 · Functional Bug] `draft-from-text` mengisi `Lokasi` menjadi `"("`** saat membedah teks `"di Jakarta Selatan (Hybrid)"`.
  3. **[P1 · Auth Flow Bug — Sudah diperbaiki, perlu tes regresi]** Akun admin baru sempat dilempar ke `/mulai` (onboarding mahasiswa) setelah login di `/masuk`; sudah diarahkan langsung ke `/admin` di `masuk-form.tsx` & `auth/callback/route.ts`, dan bug `--revoke` GoTrue `app_metadata` JSONB merge di `scripts/set_admin_role.py` sudah diperbaiki.
  4. **[P1 · Visual Polish] Tombol aksi di `AdminPageHeader` terlipat 2 baris** pada `/admin/lowongan`, `/admin/ai`, dan `/admin/umpan-balik` di Desktop `1440px`.
  5. **[P1 · Copy & Label Polish] Slug teknis mentah tampil di UI:** `assistant` di `/admin/ai`, domain huruf kecil (`teknologi`, `hukum`, `bisnis`) di `/admin/lowongan`, serta catatan mesin `intent:career_consult|doc:...` di `/admin/umpan-balik`.
  6. **[P2 · UX Clarity] Kartu kepuasan `0` sampel di `/admin/umpan-balik` menampilkan `0,0%`**, padahal belum ada data (harus menampilkan `"Belum ada"`).
  7. **[P2 · Layout & Mobile Polish]** Kartu *Peta Koreksi 17 Bidang* di `/admin/ai` melar kosong di bawah (`lg:items-start`); alignment kotak metrik `/admin/operasi` belum seragam antara Pengingat Email dan Cache Pencarian; kata `"Kedaluwarsa"` mepet kanan di `390px`.
  8. **[P2 · Perf & A11y]** Pencarian `/admin/lowongan` belum di-debounce (menembak request tiap 1 huruf → tambah debounce `300ms`); beberapa `<input>`/`<select>` belum memiliki atribut `id`/`name`.

---

## 3. Arsitektur Fitur Production Tambahan (Gelombang 1 & Gelombang 2)

### 3.1 Monitor Kuota AI & Peringatan Dini (*Budget Burn-Rate Bar*)
- **Lokasi:** Kartu Biaya AI di `/admin` + banner atas di `/admin/ai`.
- **Logika Deterministik (0 migrasi DB):**
  - Hitung persentase pemakaian `llm_budget_pct = (spent_today / budget_daily) * 100`.
  - 3 status visual bertoken (ikon + teks + warna):
    - `< 75%`: **Aman** (`bg-ok`, `text-ok`, `border-ok/30`)
    - `75% – 89,9%`: **Mendekati batas harian** (`bg-warn`, `text-warn`, `border-warn/30`)
    - `>= 90%`: **Kritis, fitur AI segera masuk mode hemat** (`bg-danger`, `text-danger`, `border-danger/30`)
  - Progress bar visual dengan cap visual `100%`, menampilkan jumlah API key LLM aktif (`llm_key_count`) serta estimasi laju pemakaian rata-rata per jam UTC hari ini.

### 3.2 Pemeriksa Tautan Mati (*Broken Link Checker*) di `/admin/lowongan`
- **Backend Endpoint:** `POST /v1/admin/opportunities/check-links`
  - Request: `{ "opportunity_ids": ["uuid", ...] | null, "limit": 20 }` (maks 25 URL per batch agar respons cepat & ramah jaringan).
  - Validasi setiap `source_url` lewat pemeriksaan SSRF-safe (hanya `http`/`https`, blokir IP privat/loopback/metadata cloud, timeout `4,5 detik`, maks 3 redirect, cek `HEAD` lalu fallback `GET` range ringan bila server menolak `HEAD` dengan `405`).
  - Response:
    ```json
    {
      "checked": 18,
      "summary": { "ok": 15, "broken": 2, "unreachable": 1 },
      "results": [
        { "id": "uuid", "title": "...", "company": "...", "source_url": "https://...", "status": "ok|broken|unreachable|blocked", "http_status": 200, "latency_ms": 410 }
      ]
    }
    ```
  - Mencatat `admin.opportunity.check_links` (hanya agregat `checked/ok/broken`) ke `audit_logs`.
- **Frontend UI:** Tombol **"Cek tautan aktif"** di `/admin/lowongan` yang menampilkan ringkasan hasil pemeriksaan (badge status tautan langsung di baris/kartu lowongan + tombol **Arsipkan 1-klik** untuk setiap lowongan dengan tautan `broken`).

### 3.3 Impor Massal Lowongan (CSV / JSON) + Deteksi Duplikat di `/admin/lowongan`
- **Backend Endpoint:** `POST /v1/admin/opportunities/bulk-import`
  - Request: `{ "items": [OpportunityCreateRequest...], "dry_run": false, "skip_duplicates": true }` (maks 100 baris per permintaan).
  - **Deteksi Duplikat Deterministik:** Normalisasi pasangan `(lower(trim(company)), lower(trim(title)))` dibandingkan terhadap seluruh baris `opportunity_feed` yang ada dan antar baris dalam batch yang sama.
  - Mode `dry_run: true`: memvalidasi seluruh baris & mengembalikan daftar `{ index, status: "valid"|"duplicate"|"invalid", reason }` tanpa menulis ke DB.
  - Mode `dry_run: false`: menyisipkan hanya baris `valid`, mengembalikan `{ inserted_count, skipped_duplicates, failed_count, errors }`, dan mencatat `admin.opportunity.bulk_import` ke `audit_logs`.
- **Frontend UI:** Modal **"Impor massal"** di `/admin/lowongan`:
  - Tombol **"Unduh templat CSV"** (UTF-8 BOM, 1 contoh baris valid).
  - Unggah file `.csv` atau `.json` (parser lokal di browser, 0 dependensi baru) → pratinjau tabel validasi (`Valid`, `Duplikat`, `Perlu diperbaiki`) → tombol **"Publikasikan N lowongan valid"**.

### 3.4 Pengumuman / Banner Global Terjadwal (`site_announcements`)
- **Migrasi SQL:** `supabase/migrations/20261231170000_site_announcements.sql`
  - Tabel `public.site_announcements`:
    - `id uuid primary key default gen_random_uuid()`
    - `title text not null` (maks 120 kar)
    - `body text not null` (maks 320 kar)
    - `tone text not null default 'info' check (tone in ('info', 'warn'))`
    - `cta_label text` (opsional, maks 40 kar)
    - `cta_href text` (opsional, hanya rute internal `/...` atau URL `https://...`)
    - `starts_at timestamptz not null default now()`
    - `ends_at timestamptz` (opsional; `null` = aktif sampai dinonaktifkan)
    - `is_active boolean not null default true`
    - `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
  - **RLS:** `SELECT` hanya diizinkan untuk baris yang `is_active = true AND starts_at <= now() AND (ends_at is null OR ends_at > now())` (publik & authenticated). Seluruh `INSERT`/`UPDATE`/`DELETE` hanya via `service_role` (FastAPI Admin).
- **Backend Endpoints:**
  - `GET /v1/announcements/active` (publik, ringan, mengembalikan maks 1–2 pengumuman aktif terbaru untuk `/beranda`).
  - `GET /v1/admin/announcements`, `POST /v1/admin/announcements`, `PATCH /v1/admin/announcements/{id}`, `DELETE /v1/admin/announcements/{id}` (Admin only + tercatat di `audit_logs`).
- **Frontend UI:**
  - Panel **"Pengumuman Global"** di `/admin/operasi`: buat/edit/nonaktifkan/hapus pengumuman + pratinjau langsung tampilan banner.
  - Strip tipis *dismissible* (disimpan di `localStorage` per `announcement.id`) di bagian atas `/beranda` mahasiswa — tanpa mengganggu layout hero dan 100% bertoken (`bg-cloud border-line text-navy` untuk `info`; `bg-warn-bg border-warn/30 text-warn` untuk `warn`).

### 3.5 Kirim Ulang Pengingat Email Gagal (*Retry Failed Reminders*) di `/admin/operasi`
- **Backend Endpoint:** `POST /v1/admin/operations/retry-failed-reminders`
  - Hanya mereset baris `public.reminders` dengan `sent_at IS NULL AND error IS NOT NULL AND send_on >= current_date` (`error = null`) agar worker pengingat mengirim ulang otomatis.
  - Mengembalikan `{ "reset_count": N }` dan mencatat `admin.reminders.retry_failed` ke `audit_logs`.
- **Frontend UI:** Tombol **"Reset antrean gagal"** (aktif bila `reminders.failed > 0`) dengan dialog konfirmasi eksplisit di kartu *Kesehatan Pengingat Email* pada `/admin/operasi`.

### 3.6 Fitur Gelombang 2 (Skala Besar — Opsional)
- **Manajemen Daftar Admin Tim di `/admin/operasi`:** `GET /v1/admin/team` & `POST /v1/admin/team/revoke` (hanya menampilkan daftar akun yang ber-role `admin`, 0 data mahasiswa, melarang admin mencabut diri sendiri).
- **Ekspor Laporan Mingguan Eksekutif (Markdown & CSV) di `/admin`:** 1-klik unduh ringkasan KPI mingguan (*client-side* dari data `/v1/admin/overview` + `/v1/admin/ai-telemetry`, 0 PII, 0 dependensi baru).
- **Pemantau Cakupan Knowledge Base Asisten di `/admin/ai`:** Menampilkan daftar 6 file KB & 65 chunk aktif plus agregat topik umpan balik negatif (`doc_id`) untuk memandu tim menambah materi KB baru.

---

## 4. Peta Eksekusi Bertahap (5 Step · 10 Substep)

> **Aturan Eksekusi:** Kerjakan **1 Step pada satu giliran**, verifikasi penuh (`ruff`, `mypy`, `pytest`, `check:tokens`, `eslint`, `tsc`, `vitest`, `next build`, dan uji live Chrome bila menyentuh UI), perbarui checklist `[x]` + tabel Log Eksekusi di bawah, lalu **langsung commit & push ke `origin/main`**.

### Step 1 — Sapu Bersih 8 Bug & Polesan UI v1 + Budget Burn-Rate Bar + Penutupan `docs/21`
- [x] **Substep 1A — Perbaikan Backend & Tes Regresi:**
  - File target: `apps/api/app/admin_service.py`, `apps/api/tests/test_admin_api.py`, `apps/web/app/auth/callback/route.test.ts`, `apps/web/app/masuk/masuk-form.test.tsx`.
  - Isi: `_sanitize_location()` pada `draft-from-text` (tidak pernah mengembalikan `"("`), unit test regresi lokasi & redirect login admin → `/admin`.
- [x] **Substep 1B — 7 Polesan UI + Budget Burn-Rate Alert Bar + Penutupan Step 4 `docs/21`:**
  - File target: `apps/web/app/admin/_components/admin-charts.tsx`, `admin-shell.tsx`, `admin-overview-client.tsx`, `apps/web/app/admin/lowongan/_components/opportunities-curator-client.tsx`, `opportunity-form-sheet.tsx`, `apps/web/app/admin/ai/_components/ai-telemetry-client.tsx`, `apps/web/app/admin/umpan-balik/_components/feedback-client.tsx`, `apps/web/app/admin/operasi/_components/operations-client.tsx`, `docs/21-admin-internal-tim.md`, `docs/adr/0019-panel-admin-internal-tim-zero-pii.md`, `CHANGELOG.md`.
  - Isi:
    1. Legend `Distribusi Cek Kelayakan` vertikal utuh (tidak terpotong).
    2. `AdminPageHeader` 1 baris rapi di Desktop `1440px`.
    3. Label Indonesia bersih untuk `assistant` (`Asisten Percakapan`), `dialog` (`Ruang Latihan`), domain lowongan, dan chip metadata catatan umpan balik.
    4. Kartu umpan balik 0 sampel tampil `"Belum ada"` (bukan `0,0%`).
    5. Alignment `/admin/ai` (`lg:items-start`) & `/admin/operasi` (rata kiri + mobile `390px` lega).
    6. Debounce `300ms` pencarian `/admin/lowongan` + atribut `id`/`name` pada seluruh input/select form admin.
    7. **Budget Burn-Rate Alert Bar** bertingkat (`< 75%`, `75–89%`, `>= 90%`) di kartu Biaya AI `/admin` & `/admin/ai`.
    8. Tandai `docs/21` Step 4 selesai, ubah status `ADR 0019` → **Diterima & Diimplementasikan**, perbarui `CHANGELOG.md`, verifikasi ulang di Chrome `1440px` & `390px`, lalu **commit & push**.

### Step 2 — Pemeriksa Tautan Mati (*Broken Link Checker*) di `/admin/lowongan`
- [x] **Substep 2A — Backend SSRF-Safe Link Checker:**
  - File target: `apps/api/app/schemas/admin.py`, `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: `POST /v1/admin/opportunities/check-links` memblokir host privat/loopback (SSRF-safe), timeout `4,5s`, membedakan `ok` / `broken` (`404`/`410`) / `restricted` (`401`/`403`/`429`/`999`) / `unreachable` / `blocked`, mencatat `audit_logs`, unit test lengkap.
- [x] **Substep 2B — UI Hasil Cek Tautan & Arsip 1-Klik:**
  - File target: `apps/web/lib/api/admin.ts`, `apps/web/lib/api/admin.test.ts`, `apps/web/app/admin/lowongan/_components/opportunities-curator-client.tsx`.
  - DoD: Tombol **"Cek tautan"** menampilkan ringkasan (`Aktif / Mati / Anti-bot / Tidak terjangkau`), badge per baris/kartu, dan tombol **Arsipkan 1-klik** untuk tautan mati; lulus seluruh test, build, dan **commit & push**.

### Step 3 — Impor Massal Lowongan (CSV / JSON) + Deteksi Duplikat di `/admin/lowongan`
- [x] **Substep 3A — Backend `bulk-import` (`dry_run` + Duplicate Detector):**
  - File target: `apps/api/app/schemas/admin.py`, `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: `POST /v1/admin/opportunities/bulk-import` mendukung `dry_run: true/false`, deteksi duplikat `(company, title)` terhadap DB & intra-batch, maks 100 baris, audit log, dan unit test lengkap.
- [x] **Substep 3B — Modal Impor Massal & Unduh Templat CSV:**
  - File target: `apps/web/lib/api/admin.ts`, `apps/web/app/admin/lowongan/_components/bulk-import-dialog.tsx`, `opportunities-curator-client.tsx`, `apps/web/lib/api/admin.test.ts`.
  - DoD: Parser CSV/JSON lokal 0 dependensi baru, tombol unduh templat CSV aman, tabel pratinjau validasi sebelum simpan, toast hasil impor, lulus seluruh test, build, dan **commit & push**.

### Step 4 — Pengumuman Global Terjadwal (`site_announcements`) & Retry Pengingat Gagal
- [x] **Substep 4A — Migrasi SQL `site_announcements` + Backend CRUD & Retry Reminders:**
  - File target: `supabase/migrations/20261231170000_site_announcements.sql`, `apps/api/app/schemas/admin.py`, `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/api/app/routers/announcements.py`, `apps/api/tests/test_admin_api.py`.
  - DoD: Migrasi diterapkan & diverifikasi langsung di Supabase DB (`RLS=true`), endpoint CRUD admin + `GET /v1/announcements/active` + `POST /v1/admin/operations/retry-failed-reminders` lulus semua test.
- [x] **Substep 4B — UI Pengelola Pengumuman, Retry Reminders & Banner di `/beranda`:**
  - File target: `apps/web/lib/api/admin.ts`, `apps/web/app/admin/operasi/_components/operations-client.tsx`, `apps/web/app/admin/operasi/_components/announcement-form-dialog.tsx`, `apps/web/app/(app)/beranda/_components/announcement-banner.tsx`, `apps/web/app/(app)/beranda/page.tsx`.
  - DoD: Admin dapat membuat/mengedit/menonaktifkan/menghapus pengumuman & mereset pengingat gagal dengan dialog konfirmasi; mahasiswa melihat banner tipis *dismissible* bertoken di `/beranda`; lulus test, QA Chrome `1440px` & `390px`, lalu **commit & push**.

### Step 5 — Gelombang 2 Opsional (Roster Tim Admin, Ekspor Laporan Eksekutif & Cakupan KB)
- [x] **Substep 5A — Roster Tim Admin & Ekspor Ringkasan Mingguan:**
  - File target: `apps/api/app/admin_service.py`, `apps/api/app/routers/admin.py`, `apps/web/app/admin/operasi/_components/operations-client.tsx`, `apps/web/app/admin/_components/admin-overview-client.tsx`.
  - DoD: Daftar admin aktif tampil di `/admin/operasi` dengan opsi cabut akses (tidak bisa mencabut diri sendiri), dan tombol **"Unduh Laporan (MD)"** di `/admin` menghasilkan laporan eksekutif Zero-PII siap rapat/presentasi.
- [x] **Substep 5B — Pemantau Cakupan Knowledge Base Asisten (`/admin/ai`) & QA Final:**
  - File target: `apps/api/app/admin_service.py`, `apps/web/app/admin/ai/_components/ai-telemetry-client.tsx`, `CHANGELOG.md`.
  - DoD: Daftar 6 dokumen KB + jumlah chunk aktif & distribusi umpan balik per topik tampil di `/admin/ai`; seluruh suite `packages/ai`, `apps/api`, `apps/web` & QA live Chrome hijau, lalu **commit & push**.

---

## 5. Log Eksekusi

| Step / Substep | Status | Tanggal | Commit | Ringkasan Bukti & Verifikasi |
| :--- | :--- | :--- | :--- | :--- |
| Audit Live v1 & Penyusunan `docs/23` | Selesai | 2026-12-31 | — | Audit live Chrome `1440x900` & `390x844` seluruh 5 halaman `/admin/*` (100% HTTP 200, 0 console error, 0 PII), mendokumentasikan 8 temuan perbaikan + peta fitur production Gelombang 1 & 2 |
| Step 1A & 1B — 8 Perbaikan + Budget Bar + Tutup `docs/21` | Selesai | 2026-12-31 | `f844e2a` | `_sanitize_location()` + budget fields di `admin_service.py`, 7 polesan UI (legend kelayakan vertikal, header 1 baris, label Indonesia domain & fitur AI, chip metadata feedback, `Belum ada` 0 sampel, alignment & mobile `390px`, debounce `300ms`, `id`/`name` form), `BudgetBurnBar` di `/admin` & `/admin/ai`, tutup `docs/21`, `ADR 0019`, & `CHANGELOG.md`; terverifikasi `ruff=0`, `mypy=0`, `test_admin_api` 10/10, `check:tokens=OK`, `eslint=0`, `tsc=0`, `next build` 28/28, & 100% PASS live Chrome `1440×900` & `390×844` |
| Step 2A & 2B — Broken Link Checker (`/admin/lowongan`) | Selesai | 2026-12-31 | `da06e29` | `POST /v1/admin/opportunities/check-links` (SSRF-safe per redirect hop, konkurensi `Semaphore(5)`, timeout `4,5s`, `HEAD`→`GET Range` fallback, 5 klasifikasi `ok/broken/restricted/unreachable/blocked`, tercatat ke `audit_logs`), UI banner ringkasan + badge per baris/kartu + Arsipkan 1-klik; `ruff=0`, `mypy=0`, `test_admin_api` 11/11, `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 8/8, `next build` 28/28, & uji live 20 tautan nyata di Chrome `1440×900` & `390×844` PASS |
| Step 3A & 3B — Impor Massal CSV/JSON + Deteksi Duplikat | Selesai | 2026-12-31 | `a533be5` | `POST /v1/admin/opportunities/bulk-import` (validasi per baris, `dry_run`, deteksi duplikat DB & intra-batch, maks 100 baris, tercatat ke `audit_logs`), parser RFC-4180 CSV/JSON lokal + `buildOpportunityCsvTemplate()` (0 dependensi baru), modal `BulkImportDialog` dengan pratinjau validasi & perapian toolbar `/admin/lowongan`; `ruff=0`, `mypy=0`, `test_admin_api` 12/12, `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 10/10, `next build` 28/28, & QA live Chrome `1440×900` & `390×844` PASS |
| Step 4A & 4B — Pengumuman Global + Retry Pengingat Gagal | Selesai | 2026-12-31 | `c853cf3` | Migrasi `20261231170000_site_announcements.sql` diterapkan langsung ke Supabase DB (`RLS=true`), CRUD `/v1/admin/announcements` + publik `GET /v1/announcements/active` + `POST /v1/admin/operations/retry-failed-reminders`, UI Pengelola Pengumuman + pratinjau langsung di `/admin/operasi`, & banner *dismissible* `AnnouncementBanner` di `/beranda`; `ruff=0`, `mypy` (48 file)=0, `test_admin_api` 13/13, `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 10/10, `next build` 28/28, & uji E2E live buat→tayang→hapus di Chrome `1440×900` & `390×844` PASS |
| Step 5A & 5B — Roster Tim, Laporan Mingguan & Cakupan KB | Selesai | 2027-01-01 | Pending commit | `GET /v1/admin/team` & `POST /v1/admin/team/revoke` (eksklusif admin, blokir cabut akses sendiri `400`, tercatat di `audit_logs`), `kb_coverage` (6 dokumen & 65 bagian aktif + penilaian topik anonim) pada `/v1/admin/ai-telemetry`, tombol `Unduh Laporan (MD)` Zero-PII di `/admin`, kartu `Roster Tim Admin Internal` di `/admin/operasi`, & kartu `Cakupan Knowledge Base Asisten` di `/admin/ai`; `packages/ai` 458 passed, `apps/api` 217 passed (`test_admin_api` 14/14), `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 15/15, `next build` 28/28, & QA live Chrome `1440×900` & `390×844` PASS |
