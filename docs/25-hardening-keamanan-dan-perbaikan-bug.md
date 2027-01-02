# Rencana Master: Hardening Keamanan (OWASP/RLS) & Perbaikan Bug Menyeluruh INTERNSYNC

**Status:** 100% Selesai — Seluruh 4/4 Step · 10/10 Substep Terverifikasi Penuh (Live SQL + Full Test Suite + Live Chrome QA)
**Tanggal:** 2027-01-02
**Cakupan:** Seluruh lapisan sistem (`supabase/migrations`, `packages/ai`, `apps/api`, `apps/web` — ruang mahasiswa & panel admin internal tim)
**Dokumen Terkait:**
- [.agents/rules/00-golden-rules.md](../.agents/rules/00-golden-rules.md) & [.agents/rules/20-ui-design.md](../.agents/rules/20-ui-design.md)
- [docs/08-keamanan-privasi.md](./08-keamanan-privasi.md)
- [docs/adr/0017-auto-portfolio-builder.md](./adr/0017-auto-portfolio-builder.md) & [docs/adr/0019-panel-admin-internal-tim-zero-pii.md](./adr/0019-panel-admin-internal-tim-zero-pii.md)
- [docs/23-admin-production-ops.md](./23-admin-production-ops.md) & [docs/24-admin-pertumbuhan-dan-laporan-bulanan.md](./24-admin-pertumbuhan-dan-laporan-bulanan.md)

---

## 1. Tujuan & Aturan Mutlak

Dokumen ini menjadi cetak biru dan pelacak tunggal untuk menaikkan ketahanan keamanan INTERNSYNC ke standar produksi (tahan terhadap serangan umum OWASP Top 10, penyalahgunaan RLS Supabase, DoS, SSRF, Open Redirect, & kebocoran privasi) sekaligus menutup seluruh **19+ bug nyata** yang ditemukan pada hasil audit menyeluruh di sisi **Mahasiswa** maupun **Panel Admin**.

### Aturan Mutlak (Tidak Boleh Dilanggar)
1. **Patuh Penuh Aturan Emas (`00-golden-rules.md`):**
   - Keputusan kelayakan 100% deterministik (Rule #1).
   - Data profil mahasiswa tidak pernah dikirim ke penyedia AI eksternal (Rule #3).
   - Tidak ada scraping (Rule #4), tidak ada klaim performa tanpa angka Golden Set (Rule #5), tidak ada dependensi baru tanpa ADR (Rule #6), dan rekaman suara tidak pernah disimpan (Rule #7).
2. **Keamanan & Privasi Zero-Compromise:**
   - Seluruh kebijakan RLS & fungsi `SECURITY DEFINER` diverifikasi langsung di Postgres Supabase aktif.
   - Tidak pernah membaca, mencetak, atau meng-commit `.env`, API key, maupun kredensial.
3. **Sistem Desain (`design/tokens.css` & `ux-writing-id`):**
   - 0 hex hardcoded (`check:tokens` wajib lulus), 0 `backdrop-blur`, 0 gradien ungu, 0 emoji sebagai ikon UI, 0 em-dash (`—`) pada salinan antarmuka, target sentuh `>= 44px`, hormati `prefers-reduced-motion`.
4. **Disiplin Eksekusi & Git:**
   - Kerjakan **1 Step per giliran**, jalankan seluruh gerbang tes (`ruff`, `mypy`, `pytest`, `rag_eval`/`assistant_eval` bila menyentuh AI, `check:tokens`, `eslint`, `tsc`, `vitest`, `next build`, & QA live Chrome bila menyentuh UI/RLS).
   - Perbarui checklist `[x]` + Log Eksekusi di dokumen ini, lalu **langsung commit & push rapi ke `origin/main`**.

---

## 2. Inventaris Lengkap Temuan Audit (Bukti Kode Nyata)

### 2.1 Temuan Keamanan (4 HIGH · 7 MEDIUM · 4 LOW)

| ID | Tingkat | Ringkasan Celah | Lokasi Kode | Dampak Jika Dibiarkan |
| :--- | :---: | :--- | :--- | :--- |
| **H-01** | **HIGH** | Bypass login di `POST /v1/assistant/chat` via tiket tamu HS256 (`CurrentUser` menerima `guest`, `assistant.py` tidak cek `is_guest`) | `apps/api/app/routers/assistant.py:39-47`, `apps/api/app/deps.py:180-189` | Siapa pun tanpa akun bisa minta tiket tamu gratis lalu menguras kuota & biaya LLM chatbot |
| **H-02** | **HIGH** | Open Redirect via backslash (`/\evil.com`) di `safeNextPath`, `/auth/callback`, & `cta_href` pengumuman | `apps/web/lib/auth/next-path.ts:1-6`, `apps/web/app/auth/callback/route.ts:11-32`, `announcement-banner.tsx:33-35`, `schemas/admin.py:194-205` | Tautan phishing memakai domain resmi INTERNSYNC untuk mengarahkan pengguna keluar situs pasca-login |
| **H-03** | **HIGH** | RLS `public.portfolios` mengizinkan `anon SELECT` langsung ke tabel mentah, membocorkan IPK/email tersembunyi (`show_gpa:false`/`show_email:false`) & `user_id` via PostgREST | `supabase/migrations/20261230103000_portfolios.sql:88-93`, `apps/web/lib/portfolio/public-loader.ts:38-55` | Siapa pun bermodal `ANON_KEY` publik bisa menyedot IPK, email pribadi, & daftar semua portofolio terbit (melanggar UU PDP) |
| **H-04** | **HIGH** | Fungsi `SECURITY DEFINER` `public.sync_reminders(uuid)` masih bisa dieksekusi `anon` & `authenticated` (hanya `REVOKE FROM public`) | `supabase/migrations/20261221120000_reminders_sync.sql:101-104`, `20261226110000_rls_hardening_retention_indexes.sql:97-137` | Pengguna/tamu bisa memanggil RPC dengan UUID acak untuk memodifikasi/menghapus pengingat milik pengguna lain |
| **M-01** | **MEDIUM** | `BodySizeLimitMiddleware` hanya membaca header `Content-Length`, bisa dilewati dengan `Transfer-Encoding: chunked` | `apps/api/app/middleware.py:29-51` | Serangan RAM DoS dengan mengirim payload *chunked* besar tanpa header `Content-Length` |
| **M-02** | **MEDIUM** | Upload poster Base64 belum memverifikasi *magic bytes* (`PNG`/`JPEG`/`WebP`) | `apps/api/app/extraction_service.py:55-86` | File non-gambar/poliglot bisa menyamar sebagai `image/png` lalu dikirim ke LLM multimodal |
| **M-03** | **MEDIUM** | SSRF port bebas & belum cek `ip.ipv4_mapped` pada `fetch_url` & `_probe_url_safe` | `packages/ai/src/internsync_ai/preprocess/fetch_url.py:35-71`, `apps/api/app/admin_service.py:665-777` | Pemindaian port non-HTTP (`:22`, `:5432`, `:6379`) & celah IPv4-mapped IPv6 |
| **M-04** | **MEDIUM** | Replay tiket tamu (`jti` dicetak tapi tidak pernah ditandai sudah dipakai) | `apps/api/app/guest_ticket.py:86-124`, `apps/api/app/confirm_service.py:482-537` | 1 tiket tamu bisa di-replay berkali-kali selama 60 menit ke `/v1/extractions/confirm` |
| **M-05** | **MEDIUM** | Tabel `public.portfolios` belum punya `CHECK` skema/ukuran DB untuk `avatar_data_url` & JSONB `projects`/`custom_blocks` | `20261230110000_portfolios_avatar.sql`, `20261230150000_portfolios_modular_layout.sql` | Pengguna nakal bisa menyuntikkan blob multi-MB atau `data:image/svg+xml` langsung lewat PostgREST |
| **M-06** | **MEDIUM** | `/openapi.json`, `/docs`, & `/redoc` terbuka permanen di production | `apps/api/app/main.py:127-132`, `apps/api/app/config.py` | Membocorkan peta penuh endpoint internal `/v1/admin/*` dan `/internal/cron/*` |
| **M-07** | **MEDIUM** | Riwayat `assistant` di `rag.py` melewati `redact_pii()` + `_escape_delimiters()`, & `collectConsultationHistory` ikut mengirim chat mutasi profil lokal ke LLM | `packages/ai/src/internsync_ai/assistant/rag.py:880-895`, `apps/web/components/assistant/assistant-context.tsx:206-219` | Risiko bocornya nilai IPK/profil dari chat mutasi lokal ke LLM eksternal (menyentuh Aturan Emas #3) & injeksi prompt lewat riwayat |
| **L-01** | **LOW** | Fallback `EMAIL_UNSUBSCRIBE_SECRET` ke `CRON_SHARED_SECRET` + belum ada rate limit di `/internal/cron/*` | `apps/api/app/main.py:93`, `apps/api/app/routers/reminders.py:33`, `apps/api/app/routers/internal.py:16-75` | Pencampuran domain kunci rahasia & endpoint cron tanpa pembatas permintaan |
| **L-02** | **LOW** | `site_announcements_touch_updated_at()` tanpa `SET search_path`, RLS `applications_own`/`tasks_own` tanpa `to authenticated`, & `jwt.decode` belum wajibkan `iss`/`exp`/`sub` | `20261231170000_site_announcements.sql:25-33`, `20261226110000`, `apps/api/app/deps.py:118-137` | Lemahnya *defense-in-depth* pada klaim JWT dan konteks fungsi SQL |
| **L-03** | **LOW** | Riwayat chat asisten & tiket tamu di `localStorage` tidak dibersihkan saat Sign Out | `apps/web/lib/assistant/history-store.ts`, `apps/web/lib/extraction/session-store.ts`, `app-workspace-shell.tsx`, `admin-shell.tsx` | Di komputer kampus/lab bersama, obrolan pengguna sebelumnya bisa terbaca pengguna berikutnya |
| **L-04** | **LOW** | Roster admin tim & cabut akses mentok di 3.000 akun (`page 1..15`) | `apps/api/app/admin_service.py:2316-2377` | Jika pengguna > 3.000, admin baru bisa tidak terlihat atau gagal dicabut lewat UI |

---

### 2.2 Temuan Bug Fitur & Engine (4 P0 · 8 P1 · 7 P2 · Polish P3)

| ID | Prioritas | Area | Ringkasan Bug Nyata | Lokasi Kode |
| :--- | :---: | :--- | :--- | :--- |
| **B-01** | **P0** | Admin Operasi | Tombol *"Bersihkan cache kedaluwarsa"* **selalu error 503** karena query memilih kolom `cache_key` yang tidak ada di `opportunity_search_cache` (seharusnya `id`) | `apps/api/app/admin_service.py:2035-2046` |
| **B-02** | **P0** | Bedah Manual | Tombol *"Isi manual di Lembar Bedah"* menyimpan `ticket: "manual-fallback"`, lalu **selalu gagal 401** saat user klik Konfirmasi (semua isian hilang) | `s0-workbench.tsx:180-185`, `session-store.ts:95-106`, `hasil/tamu/page.tsx:59-77`, `confirm_service.py:486` |
| **B-03** | **P0** | Auto-Portfolio | Input IPK di `/portofolio` menghapus titik/koma desimal setiap ketikan (`Number("3.") === 3`), mustahil mengetik `3.75` | `portfolio-studio-client.tsx:1011-1029` |
| **B-04** | **P0** | Engine AI | `ai_gate.record_usage()` crash 500 jika `LLM_MODEL_EXTRACT` tidak terdaftar di `DEFAULT_PRICES` (tidak catch `UnknownModelPrice`) | `apps/api/app/ai_gate.py:56-68` |
| **B-05** | **P1** | Eksplor Magang | Chip skill cocok di `/lowongan` hampir tidak pernah menyala hijau karena pencocokan case-sensitive (`"python"` vs `"Python"`) | `lowongan-client.tsx:50, 129-143` |
| **B-06** | **P1** | Bedah URL Tamu | Ekstraksi URL mode tamu tidak menyimpan `source_ref` ke dalam tiket tamu → tautan lowongan hilang permanen saat dikonfirmasi | `routers/extractions.py:164-170`, `guest_ticket.py:72-93` |
| **B-07** | **P1** | Ekspor PPTX | `export-pptx.ts` menyematkan `data:image/webp` yang rusak di PowerPoint desktop + `image-compress.ts` membuat PNG transparan jadi hitam saat fallback JPEG | `export-pptx.ts:386+`, `image-compress.ts:74` |
| **B-08** | **P1** | Pengingat Email | Cron `ReminderService.run()` tidak memfilter `error=is.null` → baris gagal mengantre & mencoba ulang selamanya (*starvation*); tombol retry admin juga melewatkan pengingat gagal yang `send_on`-nya kemarin walau deadline masih jauh | `reminder_service.py:55-68, 122`, `admin_service.py:2059-2075` |
| **B-09** | **P1** | Peta Persiapan | Menghapus tenggat di `/peta/[postingId]` kembali ke tanggal lama (`posting.deadline`) saat regenerate/reload | `peta-client.tsx:287-305, 480`, `plan_service.py:114` |
| **B-10** | **P1** | Ruang Latihan 3D | 5 bug balapan: klik **Jeda (Pause)** malah **mengirim jawaban setengah jadi** (`speech.stop()` memicu submit!), layar zombie bila `/finish` gagal, teks jawaban hilang saat error, `useEffect` jalan tiap ketikan, & `budget_exhausted` menolak `/turns` alih-alih memakai fallback bank soal | `practice-room-client.tsx:277-325, 586-599`, `use-speech-recognition.ts:127-139`, `practice_service.py:362-372` |
| **B-11** | **P1** | Hasil Bedah | Tombol **"Ubah"** & klik baris tetap tampil aktif pada ekstraksi yang sudah dikonfirmasi namun tidak melakukan apa-apa (tombol mati) + *unhandled promise rejection* saat konfirmasi gagal | `hasil-view.tsx:969-1023, 1362` |
| **B-12** | **P1** | Komunitas Loker | Berbagi opt-in menghidupkan ulang lowongan yang **tenggatnya sudah lewat** selama 45 hari di `opportunity_feed` | `confirm_service.py:385-391` |
| **B-13** | **P2** | Admin Kurasi & Suara | Belum ada kontrol paginasi (sebelumnya/berikutnya) pada `/admin/lowongan` (limit 60) & `/admin/umpan-balik` (limit 100) + belum ada pencarian catatan di `/admin/umpan-balik` | `opportunities-curator-client.tsx`, `feedback-client.tsx`, `admin_service.py` |
| **B-14** | **P2** | Admin Konsistensi | `expires_at <= now()` tidak dihitung sebagai kedaluwarsa di `admin_overview_metrics`, `list_opportunities`, & `archive_expired_opportunities` | `20270101180000`, `admin_service.py:1322, 1487` |
| **B-15** | **P2** | Bedah Ulang | Menempel ulang teks lowongan yang pernah dikonfirmasi mengembalikan baris `confirmed` terkunci (jalan buntu bila lowongan sudah dihapus dari `/papan`) | `extraction_service.py:25, 134-149` |
| **B-16** | **P2** | Multi-Panduan Peta | Menambahkan panduan kampus kedua menghapus seluruh tugas belum selesai dari panduan pertama (`keep_existing_guide=False`) | `plan_service.py:137-143, 293-305` |
| **B-17** | **P2** | Papan Lamaran | Mutasi status/hapus di `/papan` & `/peta` tidak memanggil `router.refresh()` dan `useState(initial)` tidak sinkron saat navigasi lunak | `papan-client.tsx:66, 152, 196`, `peta-client.tsx:177, 206` |
| **B-18** | **P2** | Eksplor Magang | Filter `/lowongan` tidak tersinkron ke URL (hilang saat tekan Back), opsi `google_cse` bikin bingung bila kata kunci kosong/CSE mati, dan `limit=200` sebelum filter | `lowongan-client.tsx:183-191, 326-341`, `opportunities_service.py:259, 345` |
| **B-19** | **P2** | Admin Pertumbuhan | CTE bulanan di `admin_growth_metrics` belum mengecualikan aktivitas pengujian akun `admin` | `20270101180000_admin_growth_and_presence.sql:195-236` |
| **B-20** | **P3** | Polish Terarah | Kuota 1,5 MB saat upload cover proyek & guard `beforeunload` di `/portofolio`; cap `Math.min(100, ...)` di KB density bar `/admin/ai`; kategori filter audit `Pengumuman & Pengingat` di `/admin/operasi`; `{ count: "exact" }` jumlah lamaran aktif `/beranda` | `portfolio-projects-editor.tsx`, `portfolio-studio-client.tsx`, `ai-telemetry-client.tsx`, `operations-client.tsx`, `beranda/page.tsx` |

---

## 3. Peta Eksekusi Bertahap (4 Step · 10 Substep)

### Step 1 — Perisai Keamanan Prioritas HIGH & Privasi Chat (`H-01..H-04`, `M-07`)
**Fokus:** Menutup seluruh celah berisiko tinggi (bypass auth AI, Open Redirect, kebocoran RLS portofolio, RPC publik lintas tenant, dan redaksi PII riwayat chat).

- [x] **Substep 1A — Migrasi SQL Hardening RLS & RPC (`supabase/migrations/20270102100000_security_rls_and_rpc_hardening.sql`):**
  1. **`H-03` (Privasi Portofolio):**
     - Cabut policy `portfolios_public_published_select` dari `public.portfolios` sehingga `anon` tidak bisa lagi query tabel `public.portfolios` secara langsung lewat PostgREST.
     - Buat fungsi `SECURITY DEFINER` `public.get_published_portfolio_by_slug(p_slug text)` (`set search_path = public`) yang hanya mengembalikan 1 baris cocok `slug` dengan `is_published = true`, **tanpa `user_id`**, dan **langsung memangkas `education.gpa`, `education.university_name`, `education.semester`, serta `public_contacts.email` di level SQL** sesuai `privacy_flags`. Grant `EXECUTE` ke `anon, authenticated, service_role`.
  2. **`H-04` (Kunci `sync_reminders`):**
     - `revoke all on function public.sync_reminders(uuid) from public, anon, authenticated; grant execute on function public.sync_reminders(uuid) to service_role;`
     - `revoke all on function public.reminders_consent_granted(uuid) from public, anon; grant execute on function public.reminders_consent_granted(uuid) to authenticated, service_role;`
     - `revoke all on function public.trg_sync_reminders_application() from public, anon, authenticated;`
     - `revoke all on function public.trg_sync_reminders_user() from public, anon, authenticated;`
  3. **`L-02` & `L-04` (Bonus SQL dalam 1 migrasi bersih):**
     - Tambah `set search_path = public` pada `public.site_announcements_touch_updated_at()`.
     - Perketat policy `applications_own` & `tasks_own` agar eksplisit `to authenticated`.
     - Tambah RPC `service_role`-only `public.admin_list_team_accounts()` (query langsung `auth.users where raw_app_meta_data->>'role' = 'admin'`, bebas batas 3.000 user!).
  4. **`M-05` (DB `CHECK` Constraint `portfolios`):**
     - Tambah `CHECK` batas panjang & skema `avatar_data_url` (`<= 120000` kar, hanya `data:image/(webp|jpeg|jpg|png);base64,...`) serta batas `pg_column_size(...) <= 2100000` pada `projects` dan `custom_blocks` (`NOT VALID` lalu `VALIDATE CONSTRAINT` agar aman terhadap baris lama).
  5. Terapkan migrasi langsung ke database Supabase aktif & uji live (`anon` ditolak membaca `portfolios`, `get_published_portfolio_by_slug` memotong `gpa` & `email` saat flag false, `sync_reminders` ter-revoke dari `anon`/`authenticated`).

- [x] **Substep 1B — Patch Auth Bypass Chatbot (`H-01`), Open Redirect (`H-02`), Public Portfolio Loader (`H-03`), & Redaksi PII Riwayat Chat (`M-07`):**
  1. **`H-01` (`apps/api/app/routers/assistant.py` & `apps/api/app/deps.py`):** Tambahkan guard eksplisit menolak `principal.is_guest` (401 `unauthorized`) pada `POST /v1/assistant/chat`, plus unit test bahwa tiket tamu ditolak `401`.
  2. **`H-02` (`apps/web/lib/auth/next-path.ts`, `announcement-banner.tsx`, `apps/api/app/schemas/admin.py`):** Tolak backslash `\`, karakter kontrol `[\u0000-\u001f]`, dan verifikasi `resolved.origin === "http://internsync.local"` via `new URL(...)`. Tambah unit test untuk `/\evil.com`, `//evil.com`, `/\t/evil.com`.
  3. **`H-03` (`apps/web/lib/portfolio/public-loader.ts`):** Ubah pemanggilan loader publik `/p/[slug]` dari `.from("portfolios").select(...)` menjadi `.rpc("get_published_portfolio_by_slug", { p_slug: slug })` (tetap pertahankan `sanitizePublicPortfolio` sebagai lapis pertahanan kedua!).
  4. **`M-07` (`packages/ai/src/internsync_ai/assistant/rag.py` & `apps/web/components/assistant/assistant-context.tsx`):** Terapkan `redact_pii()` + `_escape_delimiters()` pada **kedua role (`user` & `assistant`)** di `build_consult_messages()`, serta saring pesan aksi lokal mutasi profil (`update_profile`, `add_experience`, `profile_review`) agar tidak pernah masuk ke `collectConsultationHistory()`.

- **Verifikasi Step 1:** Uji live SQL Supabase + `packages/ai` (`ruff`, `mypy`, `pytest`), `apps/api` (`ruff`, `mypy`, `pytest`), `apps/web` (`check:tokens`, `lint`, `typecheck`, `vitest`), lalu update log `docs/25` → **commit & push**.

---

### Step 2 — Hardening Keamanan Backend, SSRF, DoS, & Sesi Klien (`M-01..M-06`, `L-01..L-04`)
**Fokus:** Memperkuat pertahanan perimeter API, mencegah DoS/SSRF/replay/info-leak, dan mengamankan sesi di perangkat bersama.

- [x] **Substep 2A — Pure ASGI Chunked Body Limit (`M-01`), Magic-Byte Poster (`M-02`), & SSRF Port/IPv4-Mapped (`M-03`):**
  1. **`M-01` (`apps/api/app/middleware.py`):** Ganti `BodySizeLimitMiddleware` menjadi pure ASGI middleware yang menghitung byte kumulatif setiap chunk `http.request` (menangkap baik `Content-Length` maupun `Transfer-Encoding: chunked`) dan langsung mengembalikan `413 payload_too_large` saat `total > MAX_REQUEST_BODY_BYTES`.
  2. **`M-02` (`apps/api/app/extraction_service.py`):** Validasi *magic bytes* setelah `base64.b64decode` (`PNG`: `\x89PNG\r\n\x1a\n`, `JPEG`: `\xff\xd8\xff`, `WebP`: `RIFF....WEBP`); tolak mismatch dengan `422 validation_error`.
  3. **`M-03` (`packages/ai/src/internsync_ai/preprocess/fetch_url.py` & `apps/api/app/admin_service.py`):** Tolak port non-standar (`parsed.port not in (None, 80, 443)`) dan periksa `ip.ipv4_mapped` (pastikan alamat IPv4-mapped IPv6 seperti `::ffff:127.0.0.1` diblokir ketat!).

- [x] **Substep 2B — Guest Ticket Single-Use `jti` (`M-04`), Swagger Prod Gate (`M-06`), JWT `iss`/`exp`/`sub` (`L-02`), Cron Secret/Rate Limit (`L-01`), & Roster Admin (`L-04`):**
  1. **`M-04` (`apps/api/app/guest_ticket.py` & `apps/api/app/confirm_service.py`):** Tandai `jti` tiket tamu sebagai terpakai (*spent*) dengan TTL 65 menit saat konfirmasi pertama sukses; percobaan replay `jti` yang sama ditolak `409 ticket_already_used` (dengan pengamanan idempotensi).
  2. **`M-06` (`apps/api/app/config.py`, `apps/api/app/main.py`, `apps/api/.env.example`):** Tambah setting `enable_openapi_docs: bool = False`; matikan `/openapi.json`, `/docs`, `/redoc` bila `False` (nonaktif bawaan di production).
  3. **`L-01` (`apps/api/app/main.py`, `routers/reminders.py`, `routers/internal.py`):** Hapus fallback diam-diam `email_unsubscribe_secret -> cron_shared_secret` (log warning bila belum diset terpisah) dan tambahkan `@limiter.limit("10/minute")` pada `/internal/cron/reminders` & `/internal/cron/retention`.
  4. **`L-02` (`apps/api/app/deps.py`):** Wajibkan `options={"require": ["exp", "sub"]}` pada `jwt.decode`, serta verifikasi `issuer` (`f"{settings.supabase_url.rstrip('/')}/auth/v1"`) bila `supabase_jwks_url` aktif (tetap kompatibel penuh dengan unit test HS256 lokal).
  5. **`L-04` (`apps/api/app/admin_service.py`):** Gunakan RPC `admin_list_team_accounts()` di `list_team_admins()` (fallback ke `list_auth_users` di unit test) dan `db.auth_user(payload.user_id)` langsung di `revoke_team_admin()`.

- [x] **Substep 2C — Pembersihan `localStorage` Saat Sign Out (`L-03`):**
  - Tambahkan helper `clearClientSessionStorage()` yang menghapus `internsync_assistant_history_v1` dan `internsync:guest-extraction` saat user mengklik Keluar di `app-workspace-shell.tsx` dan `admin-shell.tsx`.

- **Verifikasi Step 2:** Unit test lengkap untuk semua skenario (`chunked` > 8 MB → 413, fake PNG magic bytes → 422, SSRF port `:5432` & `::ffff:127.0.0.1` → blocked, replay `jti` → 409, OpenAPI mati default, JWT tanpa `exp` ditolak, sign-out bersihkan `localStorage`), jalankan `packages/ai`, `apps/api`, `apps/web` suite penuh → update `docs/25` → **commit & push**.

---

### Step 3 — Sapu Bersih Semua Bug P0 & Bug Admin/Backend (`B-01..B-04`, `B-08`, `B-12`, `B-13`, `B-14`, `B-19`, `B-20 Admin`)
**Fokus:** Memperbaiki 100% flow yang patah total (P0) dan seluruh inkonsistensi operasional Admin + Cron Pengingat.

- [x] **Substep 3A — Fix 4 Bug P0 (`B-01`, `B-02`, `B-03`, `B-04`):**
  1. **`B-01` (`apps/api/app/admin_service.py`):** Ubah `"select": "cache_key"` menjadi `"select": "id"` di `purge_expired_cache()` → tombol *"Bersihkan cache kedaluwarsa"* langsung bekerja 200 OK!
  2. **`B-02` (`apps/api/app/routers/extractions.py`, `confirm_service.py`, `apps/web/app/_components/s0-workbench.tsx`, `session-store.ts`, `hasil/tamu/page.tsx`):**
     - Tambah dukungan konfirmasi manual terautentikasi (`POST /v1/extractions/manual-confirm` atau terima `manual: true` untuk `CurrentUser` non-tamu tanpa tiket JWT) agar alur *"Isi manual di Lembar Bedah"* benar-benar tersimpan menjadi posting + lamaran dan langsung masuk `/kelayakan/[id]`!
     - Saat mode poster gagal dan user memilih isi manual, beri teks sumber bersih (bukan sekadar nama file `.png`).
  3. **`B-03` (`apps/web/app/(app)/portofolio/_components/portfolio-studio-client.tsx`):** Ganti input IPK agar memakai state teks lokal (`gpaInput`, menerima titik `.` maupun koma `,`) lalu sinkronkan nilai numerik valid `0..4` ke `draft.education.gpa` tanpa menghapus titik saat mengetik `3.75`!
  4. **`B-04` (`apps/api/app/ai_gate.py`):** Tangkap `UnknownModelPrice` di `record_usage()`, catat log warning, dan simpan pemakaian dengan `cost_usd = 0.0` agar ekstraksi tidak pernah crash 500 untuk model LLM baru.

- [x] **Substep 3B — Fix Pengingat Email (`B-08`), Komunitas Kedaluwarsa (`B-12`), & Konsistensi + Paginasi Admin (`B-13`, `B-14`, `B-19`, `B-20 Admin`):**
  1. **`B-08` (`apps/api/app/reminder_service.py` & `admin_service.py`):**
     - Tambah filter `"error": "is.null"` pada query `ReminderService.run()` agar baris gagal tidak memblokir antrean selamanya, serta fallback `application.deadline or posting.deadline`.
     - Perbaiki `retry_failed_reminders()` agar mereset pengingat gagal yang `application.deadline >= today` (bukan hanya `send_on >= today`).
  2. **`B-12` (`apps/api/app/confirm_service.py`):** Lewati pembuatan baris `opportunity_feed` bila `deadline` lowongan sudah lewat hari ini (jangan hidupkan ulang +45 hari!).
  3. **`B-14` & `B-19` (Migrasi SQL kecil `20270102103000_admin_metrics_accuracy.sql` + `admin_service.py`):**
     - Terapkan ke Supabase live: seragamkan definisi kedaluwarsa (`deadline < current_date OR (expires_at IS NOT NULL AND expires_at <= now())`) di `admin_overview_metrics()`, `list_opportunities()`, dan `archive_expired_opportunities()`.
     - Tambahkan `join student_users` pada seluruh CTE bulanan (`m_extractions`, `m_eligibility`, `m_applied`, `m_practice`, `m_portfolios`) di `admin_growth_metrics()` agar pengujian tim admin tidak mengotori grafik pertumbuhan mahasiswa.
  4. **`B-13` & `B-20 Admin` (`opportunities-curator-client.tsx`, `feedback-client.tsx`, `ai-telemetry-client.tsx`, `operations-client.tsx`):**
     - Tambahkan kontrol paginasi (*Sebelumnya / Berikutnya* + indikator halaman `offset`/`limit`) di `/admin/lowongan` dan `/admin/umpan-balik`, plus kotak pencarian catatan anonim di `/admin/umpan-balik`.
     - Kunci lebar bar kepadatan KB di `/admin/ai` dengan `Math.min(100, Math.max(8, densityPct * 3))`.
     - Pisahkan kategori filter audit `Pengumuman & Pengingat` di `/admin/operasi` agar jelas dicari.

- **Verifikasi Step 3:** Uji unit test baru untuk semua fix (termasuk `purge_expired_cache`, manual confirm, IPK input decimal, `UnknownModelPrice`, reminder `error=is.null`, expired opt-in skip), jalankan full `apps/api` + `apps/web` verification (`check:tokens`, `lint`, `typecheck`, `vitest`, `next build`) → update `docs/25` → **commit & push**.

---

### Step 4 — Sapu Bersih Bug P1 & P2 Alur Mahasiswa + QA Live Chrome Final (`B-05..B-07`, `B-09..B-11`, `B-15..B-18`, `B-20 Web`)
**Fokus:** Memastikan seluruh perjalanan mahasiswa (`/lowongan` → `/bedah` → `/hasil` → `/kelayakan` → `/peta` → `/papan` → `/portofolio` → `/latihan`) mulus tanpa tombol mati, tanpa balapan state, dan ekspor file 100% rapi.

- [x] **Substep 4A — Eksplor Magang (`B-05`, `B-18`), Bedah/Hasil (`B-06`, `B-11`, `B-15`), & Peta/Papan (`B-09`, `B-16`, `B-17`, `B-20 Beranda`):**
  1. **`B-05` & `B-18` (`lowongan-client.tsx`, `opportunities_service.py`):** Cocokkan chip skill secara case-insensitive (`skill.trim().toLowerCase()`); sinkronkan filter/pencarian `/lowongan` ke URL via `router.replace`; beri petunjuk jelas pada opsi `google_cse` saat kata kunci kosong/CSE nonaktif; dorong filter `domain`/`work_mode`/`source_type` ke query Supabase agar tidak terpotong di 200 baris.
  2. **`B-06` (`guest_ticket.py`, `routers/extractions.py`):** Simpan `source_ref` ke tiket tamu saat ekstraksi URL.
  3. **`B-11` & `B-15` (`hasil-view.tsx`, `extraction_service.py`):** Sembunyikan tombol *"Ubah"* & klik edit saat `confirmed === true`, tangkap error promise pada `onConfirm`; batasi cache reuse di `extraction_service.py` hanya untuk status `needs_review`.
  4. **`B-09`, `B-16`, `B-17`, & `B-20 Beranda` (`peta-client.tsx`, `plan_service.py`, `papan-client.tsx`, `beranda/page.tsx`):**
     - Saat mahasiswa menghapus tenggat di `/peta/[postingId]`, sinkronkan juga `postings.deadline = null` dan hapus fallback ke tanggal lama.
     - Pertahankan tugas panduan lama saat mahasiswa mengimpor panduan kampus kedua (`keep_existing_guide=True` / append terdedup).
     - Panggil `router.refresh()` pada mutasi status/hapus di `/papan` & `/peta` + sinkronkan state `initial`.
     - Gunakan `{ count: "exact" }` di `/beranda` untuk jumlah lamaran aktif sebenarnya.

- [x] **Substep 4B — Ruang Latihan 3D (`B-10`) & Auto-Portfolio PPTX/Editor (`B-07`, `B-20 Portfolio`):**
  1. **`B-10` (`practice-room-client.tsx`, `use-speech-recognition.ts`, `session-machine.ts`, `practice_service.py`):**
     - Tambah metode `speech.abort()` (batal tanpa memicu `onFinalResult`) dan pakai saat tombol **Jeda (Pause)**, Selesai, atau unmount agar klik Jeda tidak pernah mengirim jawaban setengah jadi!
     - Perbaiki dependency `useEffect` agar tidak memanggil `mic.stop()`/`speech.stop()` tiap ketikan.
     - Pertahankan `typedAnswer` & jangan masukkan jawaban hantu bila `/turns` gagal jaringan.
     - Tampilkan tombol **"Coba muat ulang rangkuman"** bila `/finish` gagal jaringan (hindari layar zombie).
     - Izinkan `practice_service.py` jatuh luwes ke bank soal bawaan saat `BudgetExhausted` (konsisten dengan fallback rubrik).
  2. **`B-07` & `B-20 Portfolio` (`export-pptx.ts`, `image-compress.ts`, `portfolio-projects-editor.tsx`, `portfolio-studio-client.tsx`):**
     - Konversi otomatis seluruh `data:image/webp` ke JPEG/PNG via offscreen `<canvas>` sebelum `slide.addImage` agar gambar tampil 100% utuh di PowerPoint desktop & LibreOffice.
     - Isi latar belakang putih di `image-compress.ts` sebelum ekspor JPEG agar PNG transparan tidak menjadi hitam.
     - Tambahkan validasi kuota total media `1,5 MB` di `PortfolioProjectsEditor`, functional snapshot `undoStack`, dan peringatan `beforeunload` saat `dirty === true`.

- [x] **Substep 4C — Verifikasi Global & QA Live Chrome Final (`1440×900` & `390×844`):**
  - Jalankan seluruh suite lintas repo:
    - `packages/ai`: `ruff`, `mypy`, `pytest`
    - `eval`: `rag_eval.py --check`, `assistant_eval.py --check`
    - `apps/api`: `ruff`, `mypy`, `pytest`
    - `apps/web`: `check:tokens`, `eslint`, `typecheck`, `vitest` (penuh), `next build`
  - Uji live di Chrome: verifikasi `/p/[slug]` via RPC baru (IPK/email tersembunyi), `/portofolio` ketik IPK `3.75`, `/lowongan` skill hijau, `/admin/operasi` tombol *"Bersihkan cache kedaluwarsa"* 200 OK, `/admin/lowongan` & `/admin/umpan-balik` paginasi, `0px` overflow, `0` error console.
  - Perbarui `CHANGELOG.md` & tandai `docs/25` **100% Selesai** → **commit & push**!

---

## 4. Log Eksekusi

| Step | Substep | Status | Ringkasan & Bukti Verifikasi | Commit |
| :--- | :--- | :---: | :--- | :---: |
| Step 1 | 1A, 1B | `[x]` | Migrasi `20270102100000_security_rls_and_rpc_hardening.sql` diterapkan live ke Supabase (`anon SELECT portfolios = False`, `get_published_portfolio_by_slug` memotong `gpa`/`email`/`user_id` di SQL, `sync_reminders` dikunci `service_role`, 5 `CHECK` constraint `portfolios` tervalidasi, `admin_list_team_accounts` RPC aktif); patch `H-01` (401 tiket tamu di `/v1/assistant/chat`), `H-02` (blokir `/\evil.com` di `safeNextPath`, `announcement-banner`, & `schemas/admin.py`), `H-03` (`public-loader.ts` via RPC), `M-07` (redaksi PII + escape delimiter pada riwayat `assistant` & eksklusi chat mutasi profil dari `collectConsultationHistory`); `packages/ai` 459/459, `apps/api` 29/29, `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 52/52 lulus | `982d102` |
| Step 2 | 2A, 2B, 2C | `[x]` | `M-01` Pure ASGI `BodySizeLimitMiddleware` (blokir chunked > 8 MB → 413), `M-02` validasi magic bytes poster (`PNG`/`JPEG`/`WebP`), `M-03` blokir port non-80/443 & `::ffff:127.0.0.1` pada `fetch_url` & admin probe, `M-04` anti-replay `jti` sekali pakai (409 `ticket_already_used`), `M-06` matikan `/openapi.json`, `/docs`, `/redoc` bawaan di produksi (`ENABLE_OPENAPI_DOCS=false`), `L-01` pisahkan `EMAIL_UNSUBSCRIBE_SECRET` dari `CRON_SHARED_SECRET` + rate limit `10/minute` di `/internal/cron/*`, `L-02` wajib `iss` & `exp`/`sub` di JWKS, `L-04` roster admin via RPC `admin_list_team_accounts` & lookup O(1) `auth_user`, `L-03` `clearClientSessionStorage()` saat Sign Out di shell mahasiswa & admin; `packages/ai` 459/459, `apps/api` **228/228**, `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 12/12 lulus | `17b537d` |
| Step 3 | 3A, 3B | `[x]` | Fix 4 bug P0 (`B-01` `purge_expired_cache` pakai kolom `id`; `B-02` `POST /v1/extractions/manual-confirm` + `/hasil/tamu` & `s0-workbench`; `B-03` input IPK desimal `/portofolio` tanpa hapus titik; `B-04` `ai_gate.record_usage` tangkap `UnknownModelPrice`), `B-08` cron pengingat filter `error=is.null` + fallback `postings.deadline` + `retry_failed_reminders` cek deadline aktif, `B-12` cegah sharing loker kedaluwarsa, migrasi live `20270102103000_admin_metrics_accuracy.sql` (`B-14` `expires_at` konsisten & `B-19` CTE bulanan eksklusi admin), `B-13` paginasi `/admin/lowongan` & `/admin/umpan-balik` + pencarian catatan `q`, `B-20 Admin` clamp bar KB & kategori audit `Pengumuman & Pengingat`; `apps/api` **229/229**, `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` 20/20, `next build` 29/29 lulus | `3691587` |
| Step 4 | 4A, 4B, 4C | `[x]` | Fix `B-05`/`B-18` (skill cocok case-insensitive, sinkron URL `/lowongan?domain=...`, penandaan `google_cse` nonaktif, dorong filter `domain`/`work_mode`/`source_type` ke Supabase query), `B-06` (`source_ref` di tiket tamu URL), `B-11`/`B-15` (sembunyikan tombol `Ubah`/klik saat `confirmed`, cache reuse hanya `needs_review`), `B-09`/`B-16`/`B-17`/`B-20 Beranda` (kosongkan `postings.deadline` + `regenerate` hormati `None`, pertahankan tugas panduan kampus saat impor panduan ke-2, `router.refresh()` & prop-sync di `/papan` & `/peta`, `{ count: "exact" }` `/beranda`), `B-10` (`speech.abort()` saat Jeda/Selesai/unmount, rollback `TURN_FAILED` anti-ghost-turn & pertahankan `typedAnswer`, layar pemulihan *"Coba muat ulang rangkuman"*, fallback bank soal saat `BudgetExhausted`), `B-07`/`B-20 Portfolio` (konversi `data:image/webp` → JPEG di `export-pptx.ts`, latar putih JPEG di `image-compress.ts`, kuota media 1,5 MB di `PortfolioProjectsEditor`, functional `undoStack` via `draftRef`, guard `beforeunload`); Verifikasi global: `packages/ai` **459/459**, `eval` `rag` **R@1/R@3/MRR@3=1.0000** & `assistant-check` **OK**, `apps/api` **230/230**, `apps/web` `check:tokens=OK`, `eslint=0`, `tsc=0`, `vitest` **70/70 file · 344/344 tes**, `next build` **29/29 route**, QA Live Chrome `1440×900` & `390×844` **5/5 PASS (0 JS error, 0 overflow)** | Commit final Step 4 |
