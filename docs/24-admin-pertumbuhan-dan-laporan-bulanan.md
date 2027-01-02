# Rencana Pengembangan: Pertumbuhan Pengguna, Laporan Bulanan & Monitor Pengunjung Live (`/admin/pertumbuhan`)

**Status:** Selesai 100% (4/4 Step · 8/8 Substep · Terverifikasi Live Chrome `1440×900` & `390×844` + Uji Real-Time Online Presence)
**Tanggal:** 2027-01-01
**Dokumen Terkait:**
- [docs/21-admin-internal-tim.md](./21-admin-internal-tim.md) (Fondasi Panel Admin v1)
- [docs/23-admin-production-ops.md](./23-admin-production-ops.md) (Admin Production Ops v2)
- [docs/adr/0019-panel-admin-internal-tim-zero-pii.md](./adr/0019-panel-admin-internal-tim-zero-pii.md) (Arsitektur Zero-PII Panel Admin)
- [.agents/rules/00-golden-rules.md](../.agents/rules/00-golden-rules.md) & [.agents/rules/20-ui-design.md](../.agents/rules/20-ui-design.md)

---

## 1. Tujuan & Prinsip Keamanan Mutlak

Dokumen ini merancang fitur **Analitik Pertumbuhan, Rapor Bulanan Lengkap, dan Monitor Pengunjung & Akun Online Real-Time** di Panel Admin Internal Tim INTERNSYNC agar tim dapat memantau perkembangan produk secara menyeluruh dari waktu ke waktu menggunakan **100% data riil dari database Supabase (nol data demo / nol angka tiruan)**.

### Aturan Mutlak (Tidak Boleh Dilanggar)
1. **Keamanan Kata Sandi (Mutlak):** Kata sandi pengguna sudah otomatis di-hash (`bcrypt`) oleh Supabase Auth (`auth.users`). Panel admin **tidak pernah membaca, mengirim, maupun menampilkan kata sandi atau hash kata sandi** di API maupun UI (sesuai standar OWASP & UU PDP).
2. **Strict Zero-PII (Opsi A — Default Terkunci, Patuh ADR 0019 & `/privasi`):**
   - Seluruh angka pengguna, pertumbuhan bulanan, dan demografi dihitung secara **agregat murni (`COUNT`, `GROUP BY`)** di dalam fungsi SQL `SECURITY DEFINER` yang hanya dapat dipanggil oleh `service_role`.
   - **Tidak ada** baris individu, nama lengkap, email mahasiswa, IPK per orang, isi CV, catatan lamaran, transkrip latihan, `user_id`, alamat IP, maupun *User-Agent* yang keluar dari database ke API admin.
   - *(Amandemen minor ADR 0019 akan dicatat pada Step 1 untuk mendokumentasikan secara transparan bahwa agregat statistik non-individu dari `auth.users` dan `profiles` diperbolehkan khusus melalui RPC `SECURITY DEFINER`.)*
3. **Murni Data Mahasiswa (Eksklusi Admin):**
   - Seluruh metrik pendaftar, WAU/MAU, dan pengunjung live **otomatis mengecualikan akun bertanda `raw_app_meta_data->>'role' = 'admin'`** serta kunjungan di rute `/admin/*` agar aktivitas tim internal tidak menggelembungkan statistik mahasiswa.
4. **Nol Dependensi Baru (Aturan Emas #6):** Seluruh backend (Postgres RPC + FastAPI) dan frontend (SVG Chart interaktif + ekspor CSV/Markdown + Presence Beacon) dibangun tanpa menambah paket baru di `package.json` maupun `pyproject.toml`.
5. **Sistem Desain (`design/tokens.css` & `ux-writing-id`):**
   - 0 hex hardcoded (`check:tokens` wajib lulus), 0 `backdrop-blur`/glassmorphism, 0 gradien ungu, 0 emoji sebagai ikon UI, 0 em-dash (`—`) pada teks UI, target sentuh `>= 44px`, hormati `prefers-reduced-motion`, format angka/tanggal Indonesia (`tabular-nums`).
6. **Disiplin Git:** Setelah tiap Step selesai dan lolos seluruh gerbang verifikasi, perbarui checklist + Log Eksekusi di dokumen ini, lalu commit & push rapi ke `origin/main`.

---

## 2. Arsitektur 3 Pilar Utama

### Pilar A — Live Presence Engine (Berapa Akun Login & Pengunjung Online Sekarang)

Dirancang ringan, tahan multi-worker/restart server, bebas PII, dan bekerja akurat untuk **pengunjung tamu** maupun **mahasiswa yang sedang login**.

#### 1. Tabel Ephemeral Postgres: `public.active_presence`
- **Migrasi:** `supabase/migrations/20270101180000_admin_growth_and_presence.sql`
- **Struktur kolom (0 PII — tidak menyimpan `user_id`, IP, atau email):**
  - `session_key text primary key` — hash SHA-256 (32 hex) dari ID tab acak `sessionStorage` browser (hilang saat tab ditutup).
  - `actor_fingerprint text` — `null` untuk tamu; untuk pengguna login diisi `sha256("presence:" || tanggal_utc || ":" || user_id)` (24 hex, otomatis berputar tiap hari sehingga tidak bisa dilacak lintas hari maupun dibalik ke `user_id`). Dipakai **khusus** untuk deduplikasi: 1 mahasiswa membuka 3 tab tetap dihitung **1 akun login online**.
  - `is_authenticated boolean not null default false`
  - `route_group text not null default '/'` — dinormalisasi ketat ke *whitelist* rute (contoh: `/kelayakan/<uuid>` → `/kelayakan`, `/p/<slug>` → `/p/[slug]`, `/peta/<uuid>` → `/peta`, `/hasil/<uuid>` → `/hasil`) sehingga tidak ada ID atau slug pengguna yang tersimpan.
  - `last_seen_at timestamptz not null default now()`
- **Index:** `idx_active_presence_last_seen on public.active_presence (last_seen_at desc)`
- **RLS:** `alter table public.active_presence enable row level security;` tanpa policy publik (akses tulis/baca hanya lewat FastAPI `service_role` melalui RPC).

#### 2. Endpoint Ringan Presence (`apps/api/app/routers/presence.py`)
- **`POST /v1/presence/heartbeat`** (publik + opsional Bearer JWT `OptionalUser`, rate-limit `60/minute` per IP):
  - Payload: `{ "session_id": "<uuid-tab>", "route": "/beranda" }`
  - Jika `route` diawali `/admin` atau `principal.role == "admin"` → langsung kembalikan `{ "ok": true, "ignored": true }` (tidak dicatat).
  - Memanggil RPC `public.upsert_active_presence(p_session_key, p_actor_fingerprint, p_is_authenticated, p_route_group)` (`< 2ms`), sekaligus membersihkan baris kedaluwarsa (`last_seen_at < now() - interval '5 minutes'`).
- **`POST /v1/presence/leave`** (opsional `navigator.sendBeacon` saat tab ditutup):
  - Payload: `{ "session_id": "<uuid-tab>" }`
  - Menghapus baris `session_key` tersebut secara instan agar angka online langsung turun dalam hitungan detik saat pengunjung menutup tab.

#### 3. Client Beacon (`apps/web/components/layout/presence-beacon.tsx`)
- Dipasang sekali di `apps/web/app/providers.tsx` (di dalam `<Suspense fallback={null}>`).
- **Perilaku hemat baterai & jaringan:**
  - Tidak aktif di rute `/admin/*` dan tidak aktif di lingkungan test (`NODE_ENV === "test"`).
  - Menyimpan UUID acak sementara di `sessionStorage` (`internsync_tab_presence_id`).
  - Mengirim heartbeat saat pertama mount, saat berpindah `route_group` (debounced `2s`), dan berkala setiap **`45 detik`** **hanya ketika `document.visibilityState === "visible"`**.
  - Saat tab kembali aktif (`visibilitychange` → `visible`), langsung kirim 1 heartbeat.
  - Saat `pagehide`, mengirim `navigator.sendBeacon` ke `/v1/presence/leave` (best-effort, tidak pernah memblokir navigasi atau melempar error UI).

#### 4. Definisi Angka Real-Time di Admin (Jendela Aktif `90 detik`)
- `online_logged_in`: jumlah `DISTINCT actor_fingerprint` dengan `is_authenticated = true` dan `last_seen_at >= now() - interval '90 seconds'`.
- `online_guests`: jumlah `session_key` dengan `is_authenticated = false` dan `last_seen_at >= now() - interval '90 seconds'`.
- `online_total`: `online_logged_in + online_guests`.
- `active_pages`: daftar terurut `{ route_group, label, count }` untuk halaman yang sedang dibuka saat ini (maks 8 halaman teratas).
- **Auto-Refresh Admin:** Di `/admin` dan `/admin/pertumbuhan`, query melakukan polling ringan setiap **`15 detik`** (`refetchInterval: 15_000`, `refetchIntervalInBackground: false` sehingga berhenti otomatis saat tab admin tidak aktif).

---

### Pilar B — Engine Pertumbuhan, Keaktifan & Rapor Bulanan (`admin_growth_metrics`)

Seluruh perhitungan dijalankan di dalam Postgres RPC `public.admin_growth_metrics(p_months int default 6)` (`SECURITY DEFINER`, `service_role` only, batas `p_months` antara `3..12`):

#### 1. KPI Ringkas Akuisisi & Keaktifan (100% Non-Admin)
- **Daftar akun mahasiswa (`student_users` CTE):**
  `from auth.users where coalesce(raw_app_meta_data->>'role', '') <> 'admin'`
- **Metrik utama:**
  - `total_users`: total seluruh akun mahasiswa terdaftar.
  - `new_users_this_month`: pendaftar baru sejak awal bulan berjalan (`date_trunc('month', now() at time zone 'Asia/Jakarta')`).
  - `new_users_prev_month`: pendaftar baru bulan lalu (WIB).
  - `mom_growth_pct`: persentase perubahan bulan ini vs bulan lalu (`null` jika bulan lalu `0` agar UI tidak menampilkan angka palsu `Infinity%`).
  - `new_users_7d` & `new_users_30d`: pendaftar baru 7 & 30 hari terakhir.
  - `dau` (24 jam), `wau` (7 hari), `mau` (30 hari): pengguna unik (`DISTINCT user_id` non-admin) yang memiliki aktivitas nyata dari gabungan `auth.users.last_sign_in_at`, `extractions.created_at`, `eligibility_runs.created_at`, `applications.updated_at`, `practice_sessions.started_at`, dan `portfolios.updated_at`.
  - `onboarding_completed`: jumlah akun mahasiswa yang sudah melengkapi profil kelayakan (`program_name` non-kosong + `semester` tidak null + `gpa` tidak null).
  - `onboarding_rate_pct`: `(onboarding_completed / total_users) * 100`.
  - `returning_users_30d`: jumlah pengguna mahasiswa yang aktif pada `>= 2` tanggal berbeda (WIB) dalam 30 hari terakhir.

#### 2. Deret Waktu Progres Bulanan (`monthly_series`, 6 atau 12 Bulan WIB)
Menggunakan `generate_series` per bulan (`Asia/Jakarta`) sehingga **tidak pernah ada bulan bolong**:
Setiap elemen berisi:
```json
{
  "month": "2027-01",
  "new_users": 14,
  "cumulative_users": 42,
  "active_users": 28,
  "extractions": 65,
  "eligibility_runs": 54,
  "applications_applied": 19,
  "practice_sessions": 12,
  "portfolios_published": 7,
  "llm_cost_usd": 0.482
}
```

#### 3. Distribusi Papan Lamaran (`application_pipeline`)
Hitungan nyata seluruh baris `public.applications` per tahap:
`saved` (*Persiapan*) · `preparing` (*Disiapkan*) · `ready` (*Siap*) · `applied` (*Dilamar*) · `interview` (*Wawancara*) · `result` (*Hasil*) · `withdrawn` (*Ditarik*).

#### 4. Demografi Agregat & *Supply vs Demand Gap* (0 PII)
- `top_programs`: Top 8 `program_name` dari `profiles` (dinormalisasi `trim` + case-insensitive, non-admin) beserta `count` dan `pct`.
- `semester_buckets`: distribusi `1-2`, `3-4`, `5-6`, `7-8`, `9+`, `Belum diisi`.
- `top_skills`: Top 10 keterampilan yang paling banyak tercatat di `profiles.skills` (agregat hitungan, 0 PII).
- `supply_demand_gap`: memetakan minat mahasiswa (`profiles.interests` → 10 domain standar di `AdminService` menggunakan `_DOMAIN_KEYWORDS` yang sama dengan kurator lowongan!) lalu membandingkannya dengan jumlah lowongan aktif valid di `opportunity_feed` per domain:
  - Menghasilkan daftar `{ domain, student_demand_count, active_opportunities_count, ratio, status: "kurang_lowongan" | "seimbang" | "surplus" }` sehingga tim kurator langsung melihat bidang apa yang paling dicari mahasiswa tetapi stok lokernya masih minim!

#### 5. Pengayaan `admin_overview_metrics()` (Halaman `/admin` Utama)
Tambahkan ringkasan cepat agar halaman Ringkasan `/admin` langsung menampilkan denyut nadi pengguna tanpa harus pindah halaman:
- `total_users`, `new_users_this_month`, `mau_30d`, `onboarding_rate_pct`
- `live_presence`: `{ online_total, online_logged_in, online_guests, active_pages }`

#### 6. Kontrak Endpoint Backend Baru
- `GET /v1/admin/growth?months=6` (validasi `months` antara `3..12`, default `6`, `AdminUser`, rate-limit `120/minute`).
- `GET /v1/admin/presence` (endpoint ultra-ringan khusus polling 15 detik, `AdminUser`, rate-limit `240/minute` — agar tidak perlu menghitung ulang seluruh agregasi 12 bulan setiap 15 detik!).

---

### Pilar C — Desain UI Studio Operate Mode (`/admin/pertumbuhan` & `/admin`)

Mengikuti 100% bahasa visual Studio Operate Mode (commit `b82e4bf`) & `design/tokens.css`:

1. **Navigasi Sidebar (`AdminShell`):**
   - Grup `Pemantauan`: `Ringkasan` (`/admin`) · **`Pertumbuhan`** (`/admin/pertumbuhan`, ikon `TrendingUp`) · `AI & Telemetry` (`/admin/ai`).
2. **Komponen `LivePresenceStrip` (dipakai di `/admin` & `/admin/pertumbuhan`):**
   - Bar kompak bertoken `bg-white border border-line-strong/80 rounded-2xl shadow-1`.
   - Indikator status live: titik hijau `bg-ok` + cincin ping lembut (`motion-safe:animate-ping`), teks **"Sedang Online Sekarang"**, timestamp pembaruan terakhir (`diperbarui tiap 15 dtk`).
   - 3 angka utama (`tabular-nums`): **Total Online** (highlight `text-navy`), **Akun Login** (badge `bg-ok-bg text-ok`), **Pengunjung Tamu** (badge `bg-cloud text-action`).
   - Deretan chip **Halaman Aktif Saat Ini** (mis. `Beranda · 2`, `Eksplor Magang · 1`), atau pesan jujur *"Belum ada pengunjung mahasiswa aktif dalam 90 detik terakhir"* bila sedang `0`.
3. **Halaman `/admin/pertumbuhan` (`GrowthClient`):**
   - **Header 1 baris (`AdminPageHeader`):** Judul *"Pertumbuhan & Rapor Bulanan"*, pill switcher rentang **`6 bulan`** / **`12 bulan`**, tombol **Unduh CSV**, tombol **Laporan (.md)**, dan tombol **Muat ulang**.
   - **Baris 1 — `LivePresenceStrip`**.
   - **Baris 2 — Architectural Hairline KPI Strip (4 sel, Cell #1 Deep Navy Spotlight):**
     1. *Total Mahasiswa Terdaftar* (`bg-navy text-white`, sub-badge `+X bulan ini` & delta MoM%).
     2. *Pengguna Aktif (MAU)* (dengan sub-info `WAU` & `DAU`).
     3. *Aktivasi Profil Kelayakan* (% selesai onboarding + mini progress bar).
     4. *Pengguna Kembali (30 Hari)* (retensi `>= 2` hari aktif).
   - **Baris 3 — Grafik Progres Bulanan Interaktif (`MonthlyGrowthSvgChart`):**
     - Switcher 6 metrik: `Pendaftar Baru` · `Bedah Lowongan` · `Lamaran Dikirim` · `Ruang Latihan` · `Portofolio Terbit` · `Biaya AI`.
     - SVG batang + garis tren halus dengan **Floating Dark Navy Hover Tooltip** (tanggal bulan, angka absolut, persentase perubahan vs bulan sebelumnya, dan total akumulasi akun), sumbu Y, *crosshair* vertikal, dan fokus keyboard (`Tab`/`Enter`).
   - **Baris 4 — Papan Lamaran & *Supply vs Demand Gap* (Grid 12 kolom):**
     - Kiri (`lg:col-span-5`): Distribusi 7 Tahap Papan Lamaran (`HorizontalBarList` bertoken + persentase tahap `Wawancara`/`Hasil`).
     - Kanan (`lg:col-span-7`): Kartu **Kesenjangan Minat vs Lowongan (*Supply-Demand Gap*)** — membandingkan minat mahasiswa vs stok lowongan aktif per bidang + badge status (`Perlu ditambah` / `Seimbang`) + tautan cepat ke `/admin/lowongan?domain=...`.
   - **Baris 5 — Demografi Agregat Mahasiswa (Grid 3 kolom, 0 PII):**
     - Kartu 1: **Top Program Studi** (`HorizontalBarList`).
     - Kartu 2: **Distribusi Semester** (bar vertikal/horizontal ringkas).
     - Kartu 3: **Top Keterampilan Populer** (chip terurut + jumlah mahasiswa).
   - **Baris 6 — Tabel Rapor Bulanan Lengkap:**
     - Tabel bersih dengan kolom: *Bulan · Pendaftar Baru · Total Akun · Aktif (MAU) · Bedah · Kelayakan · Dilamar · Latihan · Portofolio · Biaya AI*.
     - Baris ringkasan total/rata-rata periode di bagian bawah.
     - Tombol ekspor **CSV aman** (UTF-8 BOM, sanitasi formula `=+-@` di awal sel) dan **Laporan Bulanan Markdown** siap pakai untuk presentasi/evaluasi.
4. **Pembaruan Ringkasan `/admin` (`AdminOverviewClient`):**
   - Pasang `LivePresenceStrip` ringkas tepat di atas KPI strip.
   - Tambahkan metrik **Total Mahasiswa Terdaftar (+X bulan ini)** & pintasan cepat ke `/admin/pertumbuhan` pada *Quick Command Dock*.

---

## 3. Peta Eksekusi Bertahap (4 Step · 8 Substep)

### Step 1 — Database Migration, RPC Zero-PII & Amandemen ADR 0019
- [x] **Substep 1A:** Tulis migrasi `supabase/migrations/20270101180000_admin_growth_and_presence.sql` berisi:
  - Tabel `public.active_presence` (`RLS enabled`, index `last_seen_at`).
  - RPC `upsert_active_presence(...)`, `delete_active_presence(...)`, `admin_live_presence_summary()`, `admin_growth_metrics(p_months int)`.
  - Perbarui `admin_overview_metrics()` agar menyertakan `total_users`, `new_users_this_month`, `mau_30d`, `onboarding_rate_pct`.
  - Kunci seluruh izin `EXECUTE` hanya untuk `service_role`.
  - Terapkan migrasi langsung ke database Supabase aktif & verifikasi hasil RPC dengan data riil!
- [x] **Substep 1B:** Perbarui `docs/adr/0019-panel-admin-internal-tim-zero-pii.md` (amandemen transparan: agregat statistik non-individu dari `auth.users` & `profiles` via `SECURITY DEFINER` RPC, 0 PII individu, 0 password/hash).
- **Verifikasi Step 1:** Uji langsung seluruh fungsi SQL di database Supabase aktif (pastikan tidak ada error SQL, 0 PII keluar, akun `admin` ter-eksklusi dengan benar) → commit & push.

### Step 2 — Backend API Presence & Growth Analytics (`apps/api`)
- [x] **Substep 2A:** Buat `apps/api/app/routers/presence.py` (`POST /v1/presence/heartbeat` & `POST /v1/presence/leave`) dengan normalisasi *whitelist* `route_group`, daily rotating `actor_fingerprint`, dan eksklusi otomatis akun `admin` + rute `/admin/*`. Daftarkan router di `apps/api/app/main.py` / `routers/__init__.py`.
- [x] **Substep 2B:** Tambahkan `live_presence()` dan `growth_metrics(months)` (termasuk kalkulasi *Supply vs Demand Gap* lintas `_DOMAIN_KEYWORDS` dan pengayaan `overview()`) di `apps/api/app/admin_service.py`, skema di `apps/api/app/schemas/admin.py`, serta endpoint `GET /v1/admin/presence` & `GET /v1/admin/growth` di `apps/api/app/routers/admin.py`.
- **Verifikasi Step 2:** Tulis unit test lengkap di `apps/api/tests/test_admin_api.py` (guard non-admin 403, normalisasi `route_group`, eksklusi admin dari heartbeat, deduplikasi multi-tab, validasi `months`, 0 PII leak pada payload `growth` & `presence`), jalankan `uv run ruff check .`, `uv run mypy app`, `uv run pytest tests/test_admin_api.py -v` → commit & push.

### Step 3 — Frontend Presence Beacon, API Client & Grafik Progres Bulanan (`apps/web`)
- [x] **Substep 3A:** Implementasikan `PresenceBeacon` (`apps/web/components/layout/presence-beacon.tsx`) dan pasang di `apps/web/app/providers.tsx` (skip `/admin/*`, pause saat tab hidden, `sendBeacon` saat `pagehide`). Tambahkan tipe, fetcher (`fetchAdminGrowth`, `fetchAdminPresence`), serta helper ekspor (`buildSafeMonthlyReportCsv`, `buildMonthlyGrowthReportMd`) di `apps/web/lib/api/admin.ts`.
- [x] **Substep 3B:** Tambahkan komponen `LivePresenceStrip` dan `MonthlyGrowthSvgChart` (grafik SVG bulanan interaktif dengan hover tooltip gelap + delta MoM%) di `apps/web/app/admin/_components/admin-charts.tsx`, lalu daftarkan menu `Pertumbuhan` di `apps/web/app/admin/_components/admin-shell.tsx`.
- **Verifikasi Step 3:** Tambah unit test untuk helper CSV/Markdown/presence di `apps/web/lib/api/admin.test.ts` dan `admin-shell.test.tsx`; jalankan `check:tokens`, `lint`, `typecheck`, `vitest` → commit & push.

### Step 4 — Halaman `/admin/pertumbuhan`, Upgrade `/admin` & Live Chrome QA Final
- [x] **Substep 4A:** Bangun halaman `apps/web/app/admin/pertumbuhan/page.tsx` dan `apps/web/app/admin/pertumbuhan/_components/growth-client.tsx` (6 baris lengkap: Live Presence Strip, 4 KPI Hairline Strip, Grafik Progres Bulanan 6/12 bln, Papan Lamaran + Supply-Demand Gap, Demografi Agregat 3 kartu, Tabel Rapor Bulanan + Ekspor CSV/MD).
- [x] **Substep 4B:** Integrasikan `LivePresenceStrip` dan kartu pertumbuhan pengguna ke `apps/web/app/admin/_components/admin-overview-client.tsx`, perbarui `CHANGELOG.md`, lalu jalankan verifikasi penuh (`check:tokens`, `lint`, `typecheck`, `vitest`, `next build`) + **Live Chrome QA di `1440×900` & `390×844`** (termasuk simulasi pengunjung live masuk dari tab/browser mahasiswa untuk membuktikan angka Online naik secara real-time, lalu turun saat ditutup!).
- **Verifikasi Step 4:** 0 overflow desktop & mobile, 0 console/hydration error, 0 PII, semua gerbang hijau → tandai 100% selesai, commit & push ke `origin/main`.

---

## 4. Log Eksekusi

| Step | Substep | Status | Ringkasan & Bukti Verifikasi | Commit |
| :--- | :--- | :--- | :--- | :--- |
| Step 1 | 1A, 1B | `[x]` | Migrasi `20270101180000_admin_growth_and_presence.sql` diterapkan langsung ke Supabase live (`active_presence` RLS=true, 0 policy publik); uji live dedup multi-tab (`3 tab -> 1 login + 1 tamu = 2 online`) + pembersihan `0`; verifikasi `admin_growth_metrics(6)` (6 akun mahasiswa non-admin, MAU=5, WAU=5, DAU=1, returning=3, onboarding=33,3%, 6 bulan WIB lengkap, pipeline 8 lamaran, 34 loker aktif lintas domain, 0 PII) & `admin_overview_metrics()` backward-compatible; ADR 0019 diamandemen | `9b8d9ab` |
| Step 2 | 2A, 2B | `[x]` | Router `presence.py` (`POST /v1/presence/heartbeat` & `/leave` mendukung `sendBeacon` `text/plain`, whitelist `route_group`, daily rotating fingerprint, eksklusi `admin` & `/admin/*`), `AdminService.live_presence()`, `AdminService.growth_metrics(months)` + `_pretty_term` + `_build_supply_demand_gap`, pengayaan `overview()`, endpoint `GET /v1/admin/presence` & `/v1/admin/growth`; `ruff=0`, `mypy` (48 file)=0, `test_admin_api` 16/16, `pytest` 219 passed, 0 PII | `52459f0` |
| Step 3 | 3A, 3B | `[x]` | `PresenceBeacon` terpasang di `providers.tsx` (skip `/admin/*` & test, pause saat tab hidden, `sendBeacon` leave pada `pagehide`), `fetchAdminPresence`/`fetchAdminGrowth`/`formatIdMonth`/`buildSafeMonthlyReportCsv`/`buildMonthlyGrowthReportMd` di `lib/api/admin.ts`, komponen `LivePresenceStrip` & `MonthlyGrowthSvgChart` (floating dark-navy hover tooltip + delta MoM% + trend polyline) di `admin-charts.tsx`, menu `Pertumbuhan` di `admin-shell.tsx`; `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 14/14 lulus | `cf40909` |
| Step 4 | 4A, 4B | `[x]` | Halaman `/admin/pertumbuhan` (`GrowthClient` 6 baris lengkap + 6/12 bln + ekspor CSV/MD), upgrade `/admin` (`Mahasiswa terdaftar` Deep Navy spotlight + `LivePresenceStrip` + 5-card `Akses Cepat Tim`), fix bug nyata dari QA live (`SupabaseAdmin.rpc()` menangani HTTP `204 No Content` untuk RPC `void` + tes regresi `test_admin_api` 17/17 lulus), plus 2 polesan UI QA (`whitespace-nowrap` pada `Live · 15 dtk` & ruang atas tooltip batang puncak); `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 14/14, `next build` 29/29, & QA live Chrome `1440×900` + `390×844` PASS (uji tab tamu terisolasi ke `/lowongan` menaikkan `Total online: 0 -> 1` + chip `Eksplor Magang 1`, lalu tutup tab turun kembali ke `0`, `0px` overflow, `0` error console, `0` PII) | Pending push |
