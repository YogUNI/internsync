# 15 — Audit Menyeluruh Celah, Bug, dan Rencana Perbaikan (Fase 0–8.4)

**Tanggal audit:** 26 Desember 2026  
**Posisi repo yang diaudit:** cabang `main` pada commit `4e2c5b7` (pasca-merge PR #73 — Fase 8.4)  
**Cakupan:** Audit baris demi baris terhadap seluruh kode produksi dan konfigurasi (`apps/web/`, `apps/api/`, `packages/ai/`, `supabase/`, `prompts/`, `schema/`, `copy/`, `eval/`, `ml/`, `.github/workflows/`, `Dockerfile`, `docker-compose.yml`, `Makefile`) dibandingkan dengan spesifikasi `docs/00`–`docs/14` dan 7 Aturan Emas di `AGENTS.md`.

Dokumen ini menjadi **daftar induk perbaikan terverifikasi** agar tidak ada satu pun celah dari Fase 0–8.4 yang lolos ke rilis publik (Fase 9) maupun evaluasi lomba PKM-KI (Fase 10). Setiap temuan sudah dicek langsung pada berkas dan baris kode nyata.

---

## 1. Ringkasan Eksekutif & Peta Kondisi per Fase

| Tingkat Keparahan | Jumlah Temuan | Fokus Utama |
|---|---:|---|
| **Kritis (P0)** | **10** | Crash Docker (`Dockerfile`), kebocoran lintas-tenant RLS + `PlanService`, bypass rate limit via `X-Forwarded-For`, cache anggaran harian tidak reset tengah malam UTC, deadlock `/kelayakan/[id]` akibat tidak ada input IPK, `job_type` hardcoded + lowongan hilang dari papan, `sessionStorage` tamu hilang saat magic link buka tab baru, bug `pipeline.py` hapus 100% `min_semester="akhir"`, `redact_pii()` yatim, `fetch_url()` yatim + tanpa UI URL/form manual. |
| **Tinggi (P1)** | **18** | Keandalan AI (`required_documents` F1 rendah, 9/17 field tidak dikirim ke Tier 3, `segment()` yatim, `ambigu` vs `gpa_scale_unknown`, 4/8 `gap_actions` hilang, bug follow-up & prompt injection `posting_context` di Latihan), keamanan & DB (`postings_update` over-permissive, bucket `posters` tanpa batas 5 MB/MIME, auto-purge retensi belum ada, `test_rls.py` baru 4/14 tabel, JWKS fetch tiap request, `Idempotency-Key` dibuang, kebocoran `str(exc)` di 502, `unsubscribe` 200 palsu, `sync_reminders` kirim d7/d3/d1 sekaligus, `/readyz` selalu 200), dan UX inti (PWA & S11 404/error tidak ada, `signOut` sebelum `deleteAccount`, kebocoran mic + `bg-paper` + tanpa riwayat di `/latihan`, rollback & `urgent` + hapus/edit tugas & tenggat di `/peta`). |
| **Sedang (P2)** | **18** | Kontrak API (`image` 422, `save=false` diabaikan, `not_a_posting`/`413`, tamu bisa panggil `panduan`, `GET /extractions/{id}` tanpa rate limit, paginasi `export`, `guide_extraction_id` saat `regenerate=false`, `UnknownModelPrice` ditelan, tiket tamu tanpa cek 64 KB & replay `C12`, `unsubscribe` via GET tanpa expiry, `ReminderService` tanpa atomic lock), AI/Eval (`PIPELINE_VERSION` statis, celah `verify.py`, normalizer Inggris `ipk`/`semester`, bug offset Tier 1, `stream_chat` error wrapping, `rubric` presentasi 4 vs 3 bagian & Pydantic longgar, `done` masih `urgent=True`, duplikasi tugas CV/surat pengantar, asimetri ablasi eval), Frontend (dropdown enum & lock edit saat confirmed, `AppHeader`/redirect login, cache invalidation TanStack Query, `Sheet` aksesibel mobile latihan, kontrol S7/S8, target sentuh 44 px `/privasi`, safe-area dock S2, timezone `deadlineNote`), DB/Ops (`audit_logs`/`feedback` kosong, indeks panas & `SET search_path`, `.env.example` hilang 4 env, `sqlalchemy`/`asyncpg` mati, `reminders.yml` & `--forwarded-allow-ips`). |
| **Rendah (P3)** | **9** | Kebersihan repo (`apps/web/AGENTS.md` liar + 4 gambar usang), kode layar `S6 ·`/`S8 ·` di UI, `database.types.ts` usang, dead code `user_scoped_client`, `DELETE /v1/me` tidak hapus objek `posters`, `llm_usage.kind` panduan masih `"extract"`, `documents_owned=None` jadi `[]` di snapshot, degradasi budget tanpa flag UI, celah minor CI/`Makefile`/`docker-compose.yml`. |

### Status Kematangan per Fase (0–8.4)

| Fase | Status Umum | Celah Utama yang Ditemukan |
|---|---|---|
| **Fase 0 — Fondasi & Tooling** | Hampir lengkap, **1 bloker Docker** | `OPS-01` (`Dockerfile` tak menyalin `schema/`, `prompts/`, `copy/`), `OPS-02` (`/readyz` selalu 200), `OPS-03` (`.env.example` kurang 4 var), `OPS-04` (`sqlalchemy`/`asyncpg` tak terpakai), `CLN-01` (`apps/web/AGENTS.md` liar). |
| **Fase 1 — Auth & Profil** | Fungsional, **1 celah data profil + 1 bug RLS** | `FE-01` (`gpa`, `interests`, `final_year` belum ada di `/mulai` & `/akun`), `DB-06` (`test_rls.py` baru 4/14 tabel), `FE-12` (redirect login ke `/` bukan `/beranda`/`/mulai`), `FE-13` (tanpa invalidasi TanStack Query). |
| **Fase 2 — Sistem Desain & UI** | Kuat, **kurang PWA & S11** | `FE-05` (tanpa manifest PWA, ikon, `viewportFit: "cover"`, `not-found.tsx`, `error.tsx`), `FE-16` (tautan `/privasi` < 44 px), `FE-06b` (`bg-paper` tak terdefinisi di `/latihan`). |
| **Fase 3 — Engine Ekstraksi** | Inti jalan, **3 modul yatim + 2 bug akurasi** | `AI-01` (`min_semester="akhir"` terhapus 100%), `AI-02` (`redact_pii` yatim), `AI-03` (`fetch_url` yatim + bug `"masuk"`), `AI-04` (`segment`/`detect_language` yatim), `AI-05` (4 akar masalah F1 `required_documents`), `AI-06` (9/17 field diblokir dari Tier 3), `FE-02` (tanpa UI URL & form manual fallback nyata), `FE-04` (`sessionStorage` tamu hilang saat magic link buka tab baru), `API-02`/`API-03` (`Idempotency-Key` dibuang, `str(exc)` bocor di 502). |
| **Fase 4 — Mesin Kelayakan** | Deterministik 100%, **1 deadlock UI + 2 celah edge-case** | `FE-01` (`profileIsEmpty()` memakai `.some()` → deadlock tiap lowongan ber-IPK), `AI-07` (`ambigu` disamakan `requirement_not_stated` sehingga `gpa_scale_unknown` tak terjangkau), `AI-08` (`final_year` belum ada kolom DB), `FE-14` (tanpa tombol "Periksa ulang" & format bobot masih pakai titik). |
| **Fase 5 — Peta, Papan, Pengingat** | Jalan, **2 bug alur utama + 1 celah keamanan RLS** | `DB-01` (cross-tenant FK injection `applications`/`tasks` + `PlanService` tanpa filter `user_id`), `FE-03` (`job_type` hardcoded `"tidak_jelas"` & lowongan terkonfirmasi hilang dari papan sebelum `/peta` dibuka), `FE-08` (rollback optimistis & `urgent` basi + belum bisa hapus/edit tugas & tenggat lamaran), `AI-09` (4/8 dokumen hilang di `gap_actions`), `DB-05` (`sync_reminders` kirim d7/d3/d1 sekaligus), `SEC-07` (cron tanpa atomic lock). |
| **Fase 6 — Privasi & Keamanan** | Fondasi baik, **2 celah kritis keamanan + retensi belum aktif** | `SEC-01` (spoofing `X-Forwarded-For` bypass rate limit), `SEC-02` (`SupabaseUsageStore._today` tak reset tengah malam UTC), `DB-02` (`postings_update` bisa menimpa semua kolom), `DB-03` (bucket `posters` tanpa limit 5 MB/MIME), `DB-04` (auto-purge >1j / >90h belum dibangun), `SEC-04` (JWKS fetch tiap request), `FE-07` (`signOut` sebelum `deleteAccount`). |
| **Fase 7 — Evaluasi & Tuning** | Harness & ADR kuat, **masih seed v0** | `EV-01` (`golden.jsonl == smoke.jsonl`, n=20 menunggu anotasi manual 7.3), `EV-02` (asimetri ablasi 8 vs 17 field & duplikasi `quote_is_supported`), `EV-03` (`ml/` opsional C8). |
| **Fase 8.1–8.4 — Ruang Latihan** | E2E lulus, **beberapa bug runtime & UX** | `AI-10` (`next_core_index` bikin `MAX_USER_TURNS=4` mati & langkahi pertanyaan inti saat follow-up), `AI-11` (`posting_context` masuk ke pesan `system`), `FE-06` (kebocoran mic/fase nyangkut, `bg-paper`, tanpa riwayat sesi, bottom sheet manual tanpa Escape/focus trap, panel metrik langsung/timer/jeda). |

---

## 2. Status Kepatuhan 7 Aturan Emas (`AGENTS.md`)

| # | Aturan Emas | Status | Catatan Audit |
|---|---|---|---|
| 1 | Kelayakan dihitung kode deterministik, bukan LLM | **LULUS** | 0 impor LLM/OpenAI/httpx di `packages/ai/src/internsync_ai/eligibility/` dan `skills/`. |
| 2 | Bidang kosong = `tidak_disebutkan`, kutipan bukti wajib | **PERLU PERBAIKAN** | Verifikasi kutipan berjalan (0% halusinasi di seed v0), namun ada bug `AI-01` yang menghapus `min_semester="akhir"` dan celah `partial_ratio`/offset negatif di `verify.py` (`AI-13`). |
| 3 | Profil pengguna tidak pernah dikirim ke penyedia AI | **PARSIAL (PII)** | 0 kolom `profiles` dikirim ke LLM di ekstraksi maupun Ruang Latihan. **Namun** `redact_pii()` tidak terpasang (`AI-02`), sehingga email/HP/NIM/NIK dalam teks tempelan atau transkrip terkirim utuh ke LLM. |
| 4 | Tidak ada scraping; lowongan dibawa pengguna | **LULUS** | Tidak ada crawler/scraper. `fetch_url.py` sudah SSRF-safe, tinggal disambungkan (`AI-03`). |
| 5 | Tidak ada klaim performa tanpa angka golden set | **LULUS** | Semua klaim di `docs/10` & ADR 0011–0012 merujuk laporan arsip `eval/reports/*.{json,md}` (status seed v0 `n=20` dicatat jujur di `C23`). |
| 6 | Teknologi dikenal & teruji; dependensi baru butuh ADR | **PERLU BERSIH-BERSIH** | 12 ADR rapi, tetapi `sqlalchemy` & `asyncpg` terpasang di `apps/api/pyproject.toml` tanpa 1 pun import (`OPS-04`), dan `lingua-language-detector` belum terpakai di runtime (`AI-04`). |
| 7 | Rekaman suara tidak disimpan bawaan | **LULUS** | Skema latihan memakai `extra="forbid"`, `0` audio dikirim/disimpan, dan gerbang ganda consent `store_practice_transcript` aktif (`C19`). |

---

## 3. Daftar Lengkap Temuan Terverifikasi

### A. Temuan Kritis (P0 — Wajib Beres Sebelum Deploy / Demo PKM-KI)

#### `P0-01` (`OPS-01`) — `apps/api/Dockerfile` tidak menyalin `schema/`, `prompts/`, dan `copy/`
- **Lokasi:** `apps/api/Dockerfile:11-18`; `packages/ai/src/internsync_ai/{taxonomy.py:19, tier3_llm/prompt.py:16, eligibility/copy.py:21}`
- **Masalah:** `Dockerfile` hanya menyalin `packages/ai` dan `apps/api`. Saat dijalankan dalam container Docker, seluruh endpoint inti (`/v1/extractions`, `/eligibility`, `/plan`, `/practice/*`) langsung crash `FileNotFoundError` karena `/app/schema`, `/app/prompts`, dan `/app/copy` tidak ada.
- **Perbaikan:** Tambahkan `COPY schema /app/schema`, `COPY prompts /app/prompts`, `COPY copy /app/copy` di tahap `builder` `Dockerfile`, dan tambahkan uji smoke container di CI `.github/workflows/api.yml`.

#### `P0-02` (`DB-01`) — Cross-Tenant Foreign Key Injection di RLS `applications`/`tasks` + `PlanService` tanpa filter `user_id`
- **Lokasi:** `supabase/migrations/20261215100507_init.sql:212-215`; `apps/api/app/plan_service.py:128, 172-180, 260-268`; `apps/api/app/reminder_service.py:57-85`
- **Masalah:**
  1. Policy `applications_own` hanya mengecek `user_id = auth.uid()` tanpa memverifikasi `posting_id` milik `auth.uid()`. Pengguna B bisa menyisipkan `applications` menunjuk ke `posting_id` milik A; trigger `sync_reminders` membuat pengingat untuk B, lalu `ReminderService` (`service_role`) mengirim judul & nama perusahaan posting privat milik A ke email B.
  2. Policy `tasks_own` tidak memverifikasi `application_id` milik `auth.uid()`. Ditambah `PlanService._tasks()`/`_persist()` hanya memfilter `application_id` (tanpa `user_id`), pengguna B bisa menyuntikkan tugas ke peta persiapan A dan memicu konflik indeks unik `(application_id, template_key)`.
- **Perbaikan:** Migrasi baru untuk memperketat `WITH CHECK` pada `applications_own` dan `tasks_own` (`EXISTS` pemilik induk); tambahkan filter `user_id=eq.{user_id}` di seluruh query `PlanService` dan cek kepemilikan `posting.user_id == row.user_id` di `ReminderService`.

#### `P0-03` (`SEC-01`) — Spoofing `X-Forwarded-For` membypass seluruh rate limit IP & slot tamu + DoS memori
- **Lokasi:** `apps/api/app/deps.py:32-37`; `apps/api/app/routers/extractions.py:63-67`; `apps/api/app/guest_ticket.py:31, 43-48`
- **Masalah:** Fungsi IP klien mengambil elemen paling kiri `X-Forwarded-For` secara buta. Penyerang cukup mengganti header `X-Forwarded-For` tiap request untuk melewati batas tamu 5/jam, menguras anggaran LLM harian `$2`, dan menumbuhkan dict memori `GuestTickets._hits` tanpa batas.
- **Perbaikan:** Gunakan `request.client.host` yang diisi oleh `uvicorn --proxy-headers --forwarded-allow-ips=<TRUSTED_PROXY>` (atau header khusus proxy tepercaya via env), konsolidasikan ke satu fungsi di `deps.py`, dan batasi ukuran/TTL struktur slot tamu.

#### `P0-04` (`SEC-02`) — Cache `SupabaseUsageStore._today` tidak pernah reset melewati 00:00 UTC & tidak sinkron antar-worker
- **Lokasi:** `apps/api/app/usage_store.py:20, 27-36, 51-52`
- **Masalah:** `self._today` di-cache sekali seumur hidup proses tanpa melacak tanggal UTC. Jika anggaran harian habis hari ini, API akan terus menolak `budget_exhausted` besok dan seterusnya sampai restart. Query `select("llm_usage")` juga terpotong batas 1.000 baris PostgREST dan tidak sinkron di multi-worker.
- **Perbaikan:** Buat RPC Postgres `public.llm_spent_today_usd()` (`coalesce(sum(cost_usd), 0)` hari UTC berjalan) dan cache singkat (mis. 5–15 dtk) beserta tanggal UTC `(utc_date, spent_usd)`.

#### `P0-05` (`FE-01`) — Deadlock `/kelayakan/[id]` pada setiap lowongan ber-IPK + input `gpa`, `interests`, `final_year` hilang dari UI Profil
- **Lokasi:** `apps/web/lib/eligibility/view.ts:116-119`; `apps/web/app/(app)/kelayakan/[id]/eligibility-client.tsx:114-149`; `apps/web/lib/profile/schema.ts:31-50`; `apps/web/app/mulai/mulai-wizard.tsx:19-24,85-94`; `apps/web/app/(app)/akun/akun-form.tsx:61-73,263-345`
- **Masalah:** `profileIsEmpty()` menggunakan `.some((item) => item.reason_code === "profile_missing")`. Sementara itu UI `/mulai` dan `/akun` **tidak memiliki kolom input IPK (`gpa`) maupun minat bidang (`interests`) dan saklar tingkat akhir (`final_year`)** — padahal `EligibilityService` membaca `gpa` & `interests` dari DB! Akibatnya, setiap mahasiswa yang melamar lowongan bersyarat IPK langsung diblokir total dari halaman `/kelayakan/[id]` ke layar `"Profilmu masih kosong" → /mulai` dalam loop tak berujung.
- **Perbaikan:**
  1. Perbaiki `profileIsEmpty()` agar hanya `true` jika **seluruh** kriteria bersyarat bernilai `profile_missing` (tidak ada satupun `pass`/`fail`).
  2. Tambahkan input opsional **IPK (0,00–4,00)**, **Minat bidang**, dan saklar **Mahasiswa tingkat akhir** (`final_year` via migrasi kolom `profiles.final_year` — menutup `docs/11` C14) di `lib/profile/schema.ts`, `/mulai`, dan `/akun`, lalu petakan di `eligibility_service.py`.

#### `P0-06` (`FE-03`) — `job_type` di-hardcode `"tidak_jelas"` & lowongan terkonfirmasi hilang dari `/papan` dan `/beranda`
- **Lokasi:** `apps/web/app/hasil/[id]/hasil-client.tsx:59`; `apps/web/app/hasil/tamu/page.tsx:52`; `supabase/migrations/20261217120000_confirm_extraction.sql:91-106`; `apps/web/app/(app)/papan/page.tsx:41-46`; `apps/web/app/(app)/beranda/page.tsx:48-56`
- **Masalah:**
  1. Kedua halaman hasil selalu mengirim `job_type: "tidak_jelas"`, sehingga templat rencana `wajib_kuliah`, `mandiri`, dan `program_resmi` tidak pernah aktif meski sudah diekstrak/dikoreksi di bidang `program_type`.
  2. `confirm_extraction` hanya membuat `postings` (bukan `applications`), sementara `/papan` & `/beranda` hanya memuat `applications`. Bila pengguna berhenti di `/kelayakan/[id]` tanpa langsung membuka `/peta/[postingId]`, lowongan yang baru dikonfirmasi **hilang dari papan dan beranda**.
- **Perbaikan:** Kirim nilai efektif `program_type` sebagai `job_type` saat konfirmasi; buat baris `applications` berstatus `saved` secara atomik di dalam `confirm_extraction` (migrasi baru) dan perbarui `PlanService.build()` agar memajukan `saved → preparing` saat peta dibuat.

#### `P0-07` (`FE-04`) — Kontinuitas Tamu → Masuk rusak saat magic link dibuka di tab baru & koreksi hilang
- **Lokasi:** `apps/web/lib/extraction/session-store.ts:5-54`; `apps/web/app/hasil/tamu/page.tsx:29-45`; `apps/web/app/hasil/_components/hasil-view.tsx:76`
- **Masalah:** Tiket tamu disimpan di `sessionStorage` (terisolasi per tab), padahal tautan magic link dari email hampir selalu terbuka di tab baru → hasil ekstraksi tamu hilang (`"Belum ada hasil di tab ini"`). Selain itu, koreksi `draft` hanya berada di `useState` dan lenyap saat klik *"Masuk untuk menyimpan"*.
- **Perbaikan:** Pindahkan penyimpanan tiket tamu + `draft` koreksi ke `localStorage` dengan TTL keras 60 menit (dibersihkan otomatis saat kedaluwarsa, dikonfirmasi, atau logout) dan pulihkan `draft` di `/hasil/tamu`.

#### `P0-08` (`AI-01`) — Bug `pipeline.py` menghapus 100% hasil `min_semester="akhir"` menjadi `tidak_disebutkan`
- **Lokasi:** `packages/ai/src/internsync_ai/pipeline.py:98-102, 178-188`; `packages/ai/src/internsync_ai/normalize/semester.py:29-31, 85-123`
- **Masalah:** `normalize_field("min_semester", ...)` meneruskan string kanonik `"akhir"` ke `parse_min_semester("akhir")`, yang mewajibkan pola `(tingkat|semester)\s+akhir` sehingga selalu gagal dan mengembalikan `Field(value=None, status="tidak_disebutkan")`. Bukti di `eval/reports/0.1.0-cascade-gemini-3.5-flash-lite.json:401-432`: **3/3 contoh golden berlabel `"akhir"` (`g-004`, `g-008`, `g-020`) gagal total (recall 0%)**.
- **Perbaikan:** Pertahankan nilai kanonik `"akhir"` di `normalize_field()` dan `parse_min_semester()`, plus tambahkan tes regresi di `test_pipeline.py`.

#### `P0-09` (`AI-02` / `SEC-03`) — `redact_pii()` yatim (tidak pernah dipanggil sebelum kirim ke LLM)
- **Lokasi:** `packages/ai/src/internsync_ai/preprocess/pii.py:8-19`; `pipeline.py:176-177`; `guide/extract.py:90`; `practice/dialog.py:82`; `practice/rubric.py:64`
- **Masalah:** `redact_pii()` tidak pernah dipanggil di jalur produksi mana pun, sehingga email, telepon, NIM, dan NIK dalam teks lowongan/panduan/transkrip terkirim utuh ke penyedia LLM eksternal (melanggar `docs/03` §3.1 & `docs/08` §3). Regex `_PHONE` di `pii.py:8` juga belum mencakup tanda hubung/spasi (`0812-3456-7890`).
- **Perbaikan:** Perluas `_PHONE` untuk spasi/tanda hubung; jalankan Tier 1 `_contact()` pada teks `cleaned`, lalu panggil `redact_pii()` sebelum seluruh panggilan LLM (`tier3_llm`, `guide`, `practice/dialog`, `practice/rubric`) dengan verifikasi kutipan konsisten.

#### `P0-10` (`AI-03` / `API-01` / `FE-02`) — `fetch_url()` yatim (URL diekstrak mentah) + tanpa UI URL & tanpa formulir manual fallback
- **Lokasi:** `packages/ai/src/internsync_ai/preprocess/fetch_url.py:20,72-81,95-151`; `apps/api/app/extraction_service.py:36-46`; `apps/api/app/errors_from_ai.py:12-15`; `apps/web/app/_components/s0-workbench.tsx:59-86,124-146`; `apps/web/lib/api/client.ts:67-81`
- **Masalah:**
  1. `fetch_url()` tidak pernah disambungkan ke `ExtractionService` — `source_type="url"` mengirim string `"https://..."` mentah ke `pipeline.run()`. `FetchError` juga belum dipetakan ke `422 link_unreadable` di `errors_from_ai.py`.
  2. Di `fetch_url.py` sendiri ada 2 bug laten: `"masuk" in head` memicu false-positive pada kata normal seperti `"termasuk"`/`"memasuki"`, dan `include_tables=False` membuang tabel syarat lowongan.
  3. Di frontend `S0Workbench`, tidak ada mode/tab input tautan publik (wajib MVP di `docs/01` F1), dan `canFillManually()` pada galat LLM hanya merender paragraf teks pasif tanpa tombol atau formulir manual nyata (`docs/02` §1.4).
- **Perbaikan:** Perbaiki regex login (`\bmasuk\b` / sinyal login spesifik) dan `include_tables=True` di `fetch_url.py`; sambungkan `fetch_url` di `ExtractionService` + mapping `422 link_unreadable`; tambahkan tab/toggle **Teks | Tautan publik** di `S0Workbench`; sediakan jalur isi manual nyata (membuka Lembar Bedah dengan 17 bidang kosong siap isi) bila ekstraksi otomatis gagal.

---

### B. Temuan Tinggi (P1 — Keandalan, Akurasi AI, Keamanan DB, & UX Inti)

| ID | Area | Lokasi | Temuan & Rekomendasi Singkat |
|---|---|---|---|
| `P1-01` | AI / Ekstraksi | `prompts/extract_lowongan.md`, `schema/extraction.schema.json:450`, `normalize/documents.py:9-65`, `tier1_rules/rules.py:167-188` | **4 akar masalah F1 `required_documents` rendah (`0.7207`):** (1) prompt & skema tidak mencantumkan 8 enum dokumen kanonik; (2) `normalize_document()` tak mengenali kunci bergaris bawah (`surat_pengantar`) maupun frasa berimbuhan (`"CV terbaru"`, `"Academic transcript"`) sehingga lolos sebagai string mentah (FP+FN); (3) Tier 1 berhenti di baris pertama `_DOCUMENT_HINT` lalu memblokir Tier 3; (4) `g-008` melabeli `"Cover Letter"` sebagai `motivation_letter` sementara `documents.py` menolaknya, dan dokumen `(bila ada)` ikut dianggap wajib. **Fix:** cantumkan 8 enum di prompt/skema, tambah fallback `extract_documents()` + buang non-enum di `documents.py`, pindai blok bullet multi-baris di Tier 1. |
| `P1-02` | AI / Ekstraksi | `packages/ai/src/internsync_ai/pipeline.py:29-38, 147-153` | **`CORE_FIELDS` memblokir 9/17 bidang dari Tier 3** (termasuk `field_area` yang dipakai kelayakan, `benefits` F1=0.00, `preferred_skills` F1=0.07, `location` F1=0.10). **Fix:** saat Tier 3 dipanggil, minta seluruh bidang yang masih `tidak_disebutkan`/confidence < 0,75 dalam 1 panggilan JSON yang sama. |
| `P1-03` | AI / Ekstraksi | `packages/ai/src/internsync_ai/preprocess/{segment.py, language.py}`, `pipeline.py:156-191` | **`segment()` & `detect_language()` yatim:** teks hingga 30.000 karakter dikirim utuh dalam 1 panggilan LLM dan `lingua-language-detector` tak dipakai di runtime. **Fix:** hubungkan `segment(max_tokens=1500, overlap=150)` di `pipeline.py` (merge per segmen); hubungkan `detect_language()` atau hapus `lingua` via ADR. |
| `P1-04` | AI / Kelayakan | `packages/ai/src/internsync_ai/eligibility/hard.py:41-42, 148-163` | **`status="ambigu"` disamakan dengan `requirement_not_stated`:** `parse_min_gpa("IPK 85/100")` menghasilkan `status="ambigu"`, sehingga `check_gpa` langsung mengembalikan `requirement_not_stated` dan blok `gpa_scale_unknown` hampir tak pernah tercapai. **Fix:** tangani `status="ambigu"` eksplisit sebelum `requirement_not_stated` + tambah `requirement_ambiguous` di `copy/eligibility.json`. |
| `P1-05` | AI / Peta | `schema/plan_templates.yaml:18-23` | **`gap_actions` hanya memetakan 4 dari 8 dokumen** (`surat_rekomendasi`, `motivation_letter`, `ktm`, `sertifikat` hilang), sementara kunci `skill_missing` yatim tak pernah dipancarkan engine. **Fix:** lengkapi 4 `document:*` yang hilang & bersihkan `skill_missing`. |
| `P1-06` | AI / Latihan | `apps/api/app/practice_service.py:70, 340-343, 488-490`; `packages/ai/src/internsync_ai/practice/dialog.py:16-17` | **Bug giliran Ruang Latihan:** `next_core_index` selalu naik tiap jawaban meski LLM bertanya follow-up, membuat `MAX_USER_TURNS=4` mati & pertanyaan inti dilewati. **Fix:** bedakan giliran follow-up vs pertanyaan inti secara eksplisit. |
| `P1-07` | AI / Latihan | `packages/ai/src/internsync_ai/practice/dialog.py:64-75`, `prompts/interviewer.md:18-20` | **Prompt injection surface:** `posting_context` (dari teks lowongan tak terpercaya) diinterpolasi langsung ke pesan `role: "system"`. **Fix:** pindahkan konteks lowongan ke blok data berpagar pada pesan `user` pembuka + sanitasi newline & batas panjang ketat. |
| `P1-08` | DB / RLS | `supabase/migrations/20261215100507_init.sql:209-210` | **Policy `postings_update` mengizinkan klien menimpa semua kolom `postings`** (`requirements`, `source_text`, `deadline`, dll.), melanggar `docs/04` §1. **Fix:** batasi hak `UPDATE` peran `authenticated` hanya pada kolom `archived` (via `REVOKE`/`GRANT UPDATE (archived)` atau trigger). |
| `P1-09` | DB / Storage | `supabase/migrations/20261215100507_init.sql:225-231` | **Bucket `posters` tanpa batas 5 MB & whitelist MIME `image/png\|jpeg\|webp`** (default `50MiB` & tipe bebas). **Fix:** migrasi `UPDATE storage.buckets SET file_size_limit = 5242880, allowed_mime_types = array['image/png','image/jpeg','image/webp'] WHERE id = 'posters'`. |
| `P1-10` | DB / Privasi | `supabase/migrations/20261215100507_init.sql:237-238` | **Retensi & auto-purge belum dibangun** (`posters` > 1 jam, `llm_usage` & `audit_logs` > 90 hari masih berupa komentar SQL). **Fix:** fungsi SQL `public.purge_expired_data()` + endpoint `/internal/cron/retention` & jadwal cron. |
| `P1-11` | DB / Pengingat | `supabase/migrations/20261221120000_reminders_sync.sql:41-45`; `apps/api/app/reminder_service.py:57-70` | **`sync_reminders` + `ReminderService` mengirim `d7`, `d3`, `d1` sekaligus** untuk lowongan bertenggat dekat atau sudah lewat. **Fix:** hanya buat baris jika `send_on >= current_date`, lewati/hapus jika `deadline < today`, dan kirim maksimal 1 pengingat terdekat. |
| `P1-12` | DB / Tes | `apps/api/tests/integration/test_rls.py:88-232` | **`test_rls.py` hanya menguji 4 dari 14 tabel** (10 tabel lain, `storage.objects`, peran `anon`, cross-user FK, dan larangan tulis klien pada tabel server-only belum diuji). **Fix:** perluas `test_rls.py` ke seluruh 14 tabel + bucket `posters` + `anon`. |
| `P1-13` | API / Keamanan | `apps/api/app/deps.py:48-69, 105` | **JWKS di-fetch HTTP pada setiap request terautentikasi** (`PyJWKClient` dibuat ulang tiap pemanggilan) + `uuid.UUID(sub)` tanpa `try/except ValueError`. **Fix:** cache JWKS persisten TTL 300 dtk (refresh saat `kid` asing) + tangkap `ValueError` → `401`. |
| `P1-14` | API / Kontrak | `apps/api/app/routers/{extractions.py:89,92, practice.py:59}`; `extraction_service.py:112-115`; `ai_gate.py:50`; `reminders.py:40-63`; `main.py:134-137` | **4 celah keandalan API:** (a) `Idempotency-Key` dibuang (`del`) di `/extractions` & absen di `/practice/sessions`; (b) `ExtractionService` menangkap semua `Exception` dan membocorkan `str(exc)` di `detail` HTTP 502; (c) `GET /v1/email/unsubscribe` mengembalikan 200 palsu saat `admin is None`; (d) `/readyz` tidak mengecek DB/Auth/aset dan selalu HTTP 200. **Fix:** implementasikan store idempotensi, persempit `except (LLMError, FetchError)`, kembalikan 503 di `unsubscribe` & `/readyz` saat degraded. |
| `P1-15` | Frontend / PWA | `apps/web/app/layout.tsx`, `apps/web/public/`, `apps/web/proxy.ts` | **Artefak PWA & halaman galat S11 belum ada:** tidak ada `app/manifest.ts`, ikon 192/512, `viewport` (`themeColor` & `viewportFit: "cover"` untuk safe-area iOS), `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`. **Fix:** tambahkan manifest + ikon + `viewport` + halaman S11 berbahasa Indonesia. |
| `P1-16` | Frontend / Latihan | `apps/web/app/(app)/latihan/_components/practice-room-client.tsx:229-244,431,709`, `latihan/page.tsx:12-35`, `lib/practice/use-speech-recognition.ts:228-232` | **4 celah inti `/latihan`:** (a) stop kosong & timeout 8 dtk tidak mematikan `SpeechRecognition`/`MediaStream` (mic bocor & fase nyangkut) + `mic.permissionDenied` diabaikan; (b) token CSS tak terdefinisi `bg-paper` di 2 tempat; (c) tidak ada riwayat sesi latihan sebelumnya (`practice_sessions.summary` hilang dari UI sesudah reload); (d) tombol unggah poster di S0 masih stub toast `"(segera hadir)"`. **Fix:** hentikan mic lewat `useEffect` tiap keluar fase `listening` + pesan `permissionDenied`, ganti `bg-paper` → `bg-white`/`bg-cloud/55`, tampilkan riwayat `practice_sessions` di S6, aktifkan poster multimodal (`gemini-3.5-flash-lite`) atau ubah jadi info jujur non-tombol. |
| `P1-17` | Frontend / Akun | `apps/web/app/(app)/akun/akun-form.tsx:99-114` | **`signOut()` dipanggil sebelum `deleteAccount(token)`:** jika API gagal (503/429/jaringan), sesi lokal sudah terhapus sehingga pengguna ter-logout paksa dan tombol retry mati (`token === null`). **Fix:** panggil `deleteAccount(token)` dulu, lalu `signOut({ scope: "local" }).catch(() => {})` sesudah sukses. |
| `P1-18` | Frontend / Peta | `apps/web/app/(app)/peta/[postingId]/{peta-client.tsx:110-192, peta-view.tsx:88,356}` | **Bug & kekurangan CRUD Peta Persiapan:** (a) rollback optimistis `toggle` mengabaikan `context.before`; (b) `changeDue` tidak menghitung ulang `task.urgent` sehingga chip "Mendesak" tak hilang; (c) belum bisa hapus tugas, edit judul tugas, edit tenggat lamaran (`applications.deadline`), atau ganti jalur (`job_type`). **Fix:** perbaiki rollback & hitung `urgent` murni dari `isUrgent(task, today)`, tambah hapus/edit tugas + edit `applications.deadline` & `job_type`. |

---

### C. Temuan Sedang (P2 — Ketahanan, Sinkronisasi Spec, Kinerja, DevOps)

1. **`P2-01` (API — Kontrak `image`, `save`, `not_a_posting`, `413`, tamu `panduan`, rate limit `GET`):**
   - `source_type="image"` masih 422 (`extractions.py:94-97`); jika diaktifkan di MVP untuk poster Instagram (`docs/11` B1), perlu dukungan multimodal `image_url` di `OpenAICompatibleClient` + cleanup objek `posters`.
   - `request.save=false` diabaikan (`extraction_service.py:69`); tamu bisa memanggil `doc_kind="panduan"` (`extractions.py:101`); `GET /v1/extractions/{id}` tanpa `@limiter.limit` (`extractions.py:146`); belum ada middleware `413 payload_too_large` & detektor `422 not_a_posting`.
2. **`P2-02` (API — `ExportService` & `PlanService` & `PracticeService`):**
   - `ExportService.build()` (`export_service.py:81-99`) terpotong `max_rows=1000` (tanpa paginasi) dan mengembalikan `200 {}` bila `admin is None`.
   - `PlanService.build()` (`plan_service.py:109-115`) diam-diam mengabaikan `guide_extraction_id` bila `regenerate=false`; `_persist()` (`plan_service.py:267`) menghapus `template_key IS NULL` & menghapus tugas `source='guide'` eksisting saat regenerasi tanpa panduan baru.
   - `PracticeService._record_usage()` (`practice_service.py:319-326`) menelan `UnknownModelPrice` (`$0` budget), dan `extraction_service.py:114-117` tak mencatat token bila `extract_fields` gagal setelah retry.
3. **`P2-03` (API — Keamanan Tiket Tamu, Unsubscribe, & Konkurensi Cron):**
   - `MAX_PAYLOAD_BYTES` (64 KB) di `guest_ticket.py:18` tidak pernah dicek; `source_ref` tak disimpan di tiket; replay `jti` (`C12`) perlu Redis di produksi.
   - `GET /v1/email/unsubscribe` (`email_service.py:91-109`, `reminders.py:16-63`) mengubah state DB via `GET` (rentan prefetch antivirus email) dan token tidak punya `exp`.
   - `ReminderService.run()` (`reminder_service.py:57-146`) tanpa atomic claim (`FOR UPDATE SKIP LOCKED`), baris unconsented tidak dihapus, dan baris gagal retry selamanya menyumbat batch 200.
4. **`P2-04` (AI — Verifikasi Kutipan, Normalizer EN, Offset Tier 1, & `PIPELINE_VERSION`):**
   - `Evidence.start/end` (`models.py:22-23`) tanpa `ge=0`; `verify.py:17-26` memakai `fuzz.partial_ratio` simetris tanpa batas panjang kutipan vs teks sumber.
   - `ipk.py` belum mencocokkan `GPA` bahasa Inggris (`g-005`, `g-008`, `g-015`); `semester.py` melewatkan `final-year` (`g-008`) dan `smt` (`g-003`).
   - `tier1_rules/rules.py:123-152, 236-259`: offset `_first_label` & `_date_field` bisa bergeser, dan `_skills` berhenti di baris pertama.
   - `PIPELINE_VERSION = "0.1.0"` statis (`pipeline.py:26`), belum format komposit `r3+ner:none+llm:<id>+p:<hash>` (`docs/03` §8).
   - `OpenAICompatibleClient.stream_chat()` (`openai_compatible.py:100-127`) tidak membungkus `TimeoutException`/`TransportError` ke `LLMUnavailable`.
5. **`P2-05` (AI — Kelayakan, Rencana, & Latihan):**
   - `eligibility/engine.py:158-171`: `interest` menurunkan `skill_score` walau `profile.interests` kosong; `via` (`lines 90-97`) bisa salah melabeli `alias`/`fuzzy` sebagai `"exact"`.
   - `plan/generator.py:18-19, 64-67` & `plan_service.py:311`: tugas `done` tetap `urgent=True`; duplikasi tugas `siapkan_cv` + `document:cv` dan `surat_pengantar` + `document:surat_pengantar`; dua tugas user berjudul sama saling menimpa; `plan/templates.py` mengabaikan `INTERNSYNC_SCHEMA_DIR` & tanpa cache.
   - `practice/`: `presentasi` memakai 4 bagian (`personas.py:19`) vs 3 di `docs/07` §5; `RubricResult` Pydantic (`practice/types.py:45-61`) lebih longgar dari `rubric.schema.json` (loloskan `parts: []` / `advice: ""`); ambang tempo `165` WPM (`practice/metrics.py:11`) vs `170` di `docs/07` §8.
6. **`P2-06` (Eval — Asimetri Ablasi & Duplikasi):**
   - `eval/harness.py:137-186` membandingkan cascade (8 `CORE_FIELDS`) vs LLM-only (17 field) pada `overall_f1`; `eval/metrics.py:146-159` menduplikasi `_quote_is_supported`; `Makefile eval-full` hanya menjalankan `--tiers rules`.
7. **`P2-07` (DB — Indeks Panas, `SET search_path`, & `audit_logs`/`feedback`):**
   - Indeks hilang di `practice_sessions(user_id, started_at desc)`, `practice_turns(session_id, turn_index)` & `(user_id)`, `extraction_corrections(user_id)`, `reminders(user_id)`; indeks `extractions(text_hash)` global mubazir.
   - 4 fungsi Postgres (`set_updated_at`, `application_can_move`, `enforce_application_status_transition`, `reminders_consent_granted`) tanpa `SET search_path = public` (peringatan Supabase Security Advisor).
   - Tabel `audit_logs` & `feedback` belum pernah ditulis oleh API/web (`docs/01` F8, `docs/04` §2).
8. **`P2-08` (Frontend — Edit S2, Redirect/Cache, Aksesibilitas & UI Latihan):**
   - `HasilView` (`hasil-view.tsx:637-671`, `fields.ts:151-219`): `work_mode`/`program_type` pakai `<input type="text">` rawan 422, `program_type` tampil mentah (`"wajib_kuliah"`), tombol edit tetap aktif saat `confirmed === true`; dock mobile `bottom-14` tidak memperhitungkan `safe-area-inset-bottom`.
   - Login mengarah ke `/` (halaman `/` tidak sadar status login); `/akun` & `/mulai` tidak menginvalidasi cache TanStack Query `["eligibility"]`/`["consents"]`; `/kelayakan/[id]` tanpa tombol `"Periksa ulang"`, bobot pakai titik `0.50` bukan koma `0,50`, dan `not_applicable` ikut penyebut progres.
   - `/latihan`: bottom sheet transkrip mobile (`practice-room-client.tsx:509-550`) memakai `<div>` manual tanpa primitif `Sheet` (tanpa Escape/focus trap); `focus:outline-none` ad-hoc; belum ada panel metrik langsung, timer, tombol Jeda, `MetricBar` di S8, dan toggle consent inline.
   - `/privasi`: tautan daftar isi & footer (`privasi/page.tsx:38-51, 110-117`) belum `min-h-11` (target sentuh < 44 px).
   - `application-card.tsx:33-66`: `new Date("YYYY-MM-DD")` (risiko UTC timezone) dipanggil saat render.
9. **`P2-09` (Ops & Dependensi):**
   - `apps/api/.env.example` kehilangan `EMAIL_PROVIDER`, `EMAIL_UNSUBSCRIBE_SECRET`, `WEB_APP_URL`, `API_PUBLIC_URL` (berisiko link email produksi ke `localhost`!) dan memuat `LLM_HOURLY_LIMIT`/`DATABASE_URL`/`LLM_PROVIDER` yang tak dipakai.
   - `sqlalchemy` & `asyncpg` di `apps/api/pyproject.toml` tidak dipakai sama sekali (`0` import) — butuh ADR pembaruan `docs/11` C9 lalu hapus.
   - `.github/workflows/reminders.yml:24` rawan trailing slash 404 & tanpa `--max-time`; `Dockerfile:33` perlu dukungan `FORWARDED_ALLOW_IPS`.

---

### D. Temuan Rendah & Kebersihan Repo (P3)

1. **`P3-01`:** Berkas untracked liar `apps/web/AGENTS.md` (auto-dibuat Next 16 `next dev` → tambahkan ke `.gitignore`) + 4 gambar tak terpakai di `apps/web/public/images/{eligibility-blueprint,hero-anatomy,privacy-vault,route-board}.jpg`.
2. **`P3-02`:** Kode layar internal `S6 · ` & `S8 · ` muncul di teks UI `/latihan`.
3. **`P3-03`:** `apps/web/lib/supabase/database.types.ts` belum memuat 4 fungsi SQL dari migrasi 20261217–20261221 (`make db-types`).
4. **`P3-04`:** `llm_usage.kind` untuk panduan tercatat `"extract"` alih-alih `"guide"`; `eligibility_runs.profile_snapshot` mengubah `documents_owned=None` menjadi `[]`; degradasi `budget_exhausted` tidak mengirim flag/header ke UI.
5. **`P3-05`:** Dead code `user_scoped_client()` di `apps/api/app/db.py:133-143` (memakai service key sebagai `apikey`); `DELETE /v1/me` belum menghapus objek Storage `posters/<user_id>/`; `normalize/{skills,majors}.py` menduplikasi logika `skills/taxonomy.py`; subpaket kosong `packages/ai/src/internsync_ai/eval/__init__.py`.
6. **`P3-06`:** `BoardList` mobile tidak otomatis reset chip filter bila kartu terakhir di status itu dipindahkan; `/mulai` & `/akun` tidak mengecek error query awal sebelum merender form kosong; `AppHeader` tidak menandai tab aktif pada `/kelayakan/*` & `/peta/*`.
7. **`P3-07`:** `Makefile` & CI: `mypy` hanya mengecek `app` (bukan `tests`), `Makefile` tak mengecek `packages/ai` & `eval` mypy, `security.yml` tidak memverifikasi SHA-256 tarball `gitleaks`, `docker-compose.yml` meng-override `ALLOWED_ORIGINS`, `providers.py:13` mensyaratkan `LLM_MODEL_EXTRACT` walau hanya `LLM_MODEL_DIALOG` yang diisi.

---

## 4. Bagian Opsional / Manual Tim (Bukan Bug Kode, Wajib Dicatat untuk PKM-KI)

- **Fase 7.3 — Ekspansi Golden Set:** Saat ini masih *seed v0* (`n=20`, `docs/11` C23). Perlu diperluas ke **100–150 lowongan publik berlabel ganda** (Cohen's kappa ≥ 0,7) + verifikasi ulang `eval/reports/jalur-a-comparison.md` & ADR pembaruan `GOLDEN.sha256` sebelum klaim angka akhir di proposal PKM-KI.
- **Fase 7.5 — Jalur B (Fine-tuning IndoBERT NER di `ml/`):** Opsional (`docs/11` C8); dapat dikerjakan setelah 7.3 bila waktu memungkinkan sebagai nilai tambah rekayasa riset.
- **Fase 8.5 — Uji Manual Mikrofon Nyata:** Pengujian suara langsung di Chrome & Edge (ruangan senyap & berisik) + pencatatan WER sampel oleh tim.
- **Fase 8 Tahap 2–3 (`8.6–8.13`) — Karakter 3D VRM & Reaksi Adaptif:** Opsional sesuai `docs/10`; boleh dikerjakan setelah celah P0–P1 beres atau setelah Fase 9 deploy publik stabil.
- **Fase 9–10 — Pengerasan Rilis & Luaran PKM-KI:** Lighthouse CI (LCP ≤ 2,5 dtk), Sentry + dashboard `llm_usage` & peringatan 80%, kontak privasi resmi (`C20`), Redis multi-worker (`C10`/`C24`), deploy produksi (Vercel + Fly.io/Render + Supabase cloud + Resend + cron), survei ≥ 100 & uji pengguna 30–50 mahasiswa (+ pembanding chatbot umum `A1`), logbook Simbelmawa, Dokumen Teknis, dan proposal Bab 1–4.

---

## 5. Peta Eksekusi Perbaikan Terstruktur (PR Kecil, 1 Fokus = 1 PR)

Setiap batch di bawah dirancang agar dapat dikerjakan satu per satu mengikuti aturan `AGENTS.md` & `docs/14` §3 (1 cabang → tes lebih dulu → verifikasi nyata → update `docs/` & `CHANGELOG.md` → 8 CI checks hijau → merge):

| Urutan | Nama Batch / Cabang | Cakupan Temuan yang Ditutup | Dampak Utama |
|---|---|---|---|
| **Batch 1** | `fix/audit-1-docker-sec-usage` (**SELESAI**) | `P0-01` (Dockerfile), `P0-03` (`X-Forwarded-For`), `P0-04` (`UsageStore` UTC RPC), `P1-13` (JWKS cache), `P1-14` (`/readyz`, `Idempotency-Key`, `str(exc)` 502, `unsubscribe` 503), `P2-09` (`.env.example`, `FORWARDED_ALLOW_IPS`) | Backend aman, hemat biaya, siap deploy di Docker tanpa crash 500. |
| **Batch 2** | `fix/audit-2-db-rls-retention` (**SELESAI**) | `P0-02` (RLS FK `applications`/`tasks` + `PlanService` `user_id`), `P1-08` (`postings` update hanya `archived`), `P1-09` (bucket `posters` 5 MB + MIME), `P1-10` (cron retensi `posters` >1j & `llm_usage`/`audit_logs` >90h), `P1-11` (`sync_reminders` & `ReminderService` tenggat dekat/lewat), `P1-12` (`test_rls.py` 14 tabel + storage + anon), `P2-03` (atomic cron lock & unsubscribe POST/expiry), `P2-07` (indeks panas & `SET search_path`), `P3-03` (`database.types.ts`) | Keamanan database & privasi UU PDP kedap air, seluruh 14 tabel teruji RLS. |
| **Batch 3** | `fix/audit-3-ai-pipeline-accuracy` (**SELESAI**) | `P0-08` (`min_semester="akhir"`), `P0-09` (`redact_pii` sebelum LLM), `P0-10` (bagian `fetch_url` bug `"masuk"` & `include_tables` + sambungkan ke API), `P1-01` (4 perbaikan `required_documents`), `P1-02` (kirim 17 bidang kosong ke Tier 3), `P1-03` (`segment()` di pipeline), `P1-04` (`ambigu`/`gpa_scale_unknown`), `P1-05` (4 `gap_actions` dokumen), `P2-04` (`verify.py`, normalizer EN, offset Tier 1, `PIPELINE_VERSION`, `stream_chat`), `P2-05` (`done` bukan urgent, dedup CV/surat, `templates.py`), `P2-06` (eval ablasi setara & jalankan ulang benchmark!) | Akurasi ekstraksi AI melonjak nyata (`core_f1` 0,9105 → **0,9431**, `overall_f1` 0,6874 → **0,8385**, `min_semester` **1,0000**, `required_documents` 0,7207 → **0,9369**, `halluc=0,00%`), PII teredaksi 100%, URL publik jalan. |
| **Batch 4** | `fix/audit-4-profil-kelayakan-alur` (**SELESAI**) | `P0-05` (`profileIsEmpty` + input `gpa`, `interests`, `final_year` di `/mulai` & `/akun` + migrasi `profiles.final_year`), `P0-06` (`job_type` dari `program_type` + buat `applications` `saved` otomatis saat konfirmasi), `P0-07` (tamu `localStorage` 60 mnt + simpan draft koreksi), `P1-17` (`deleteAccount` sebelum `signOut`), `P2-08` (dropdown enum & lock edit S2, invalidasi cache TanStack Query, tombol "Periksa ulang" & format koma S3, redirect login `/beranda` & landing sadar sesi) | Alur inti mahasiswa (Tempel → Bedah → Kelayakan → Papan) mulus 100% tanpa deadlock atau data hilang. |
| **Batch 5** | `fix/audit-5-url-poster-manual` (**SELESAI**) | `P0-10` (UI tab **Teks \| Tautan publik \| Poster** di `S0Workbench` + formulir isi manual nyata saat AI gagal), `P2-01` (aktifkan ekstraksi **Poster multimodal** via `gemini-3.5-flash-lite` tanpa menyimpan poster, hormati `save=false`, tolak tamu `panduan`, tambah `413` & rate limit `GET /extractions/{id}`) | Fitur bintang untuk mahasiswa Indonesia: bisa tempel teks, tempel tautan publik, unggah poster Instagram, atau isi manual! |
| **Batch 6** | `fix/audit-6-peta-papan-crud` (**SELESAI**) | `P1-18` (rollback optimistis `toggle`, recalculation `urgent`, hapus/edit tugas, edit `applications.deadline` & `job_type` di `/peta`), `P2-02` (`guide_extraction_id` & pertahankan tugas guide saat regenerasi, paginasi `ExportService`), `P2-08` (`deadlineNote` timezone lokal), `P3-06` (reset chip filter mobile `BoardList`) | Peta Persiapan & Papan Lamaran lengkap untuk penggunaan nyata jangka panjang. |
| **Batch 7** | `fix/audit-7-latihan-hardening` (**SELESAI**) | `P1-06` (logika follow-up vs core turns `PracticeService`), `P1-07` (isolasi `posting_context` dari `system` prompt), `P1-16` (perbaiki kebocoran mic/fase nyangkut + `permissionDenied`, ganti `bg-paper`, tambah riwayat sesi latihan di S6), `P2-05` (sinkronisasi rubrik `presentasi`, validator Pydantic `RubricResult`, tempo 165/170), `P2-08` (primitif `Sheet` aksesibel mobile, metrik langsung/timer/jeda/toggle consent inline/MetricBar S8), `P3-02` (hapus prefiks `S6 ·`/`S8 ·`) | Ruang Latihan Tahap 1 bebas bug, bebas prompt injection, dan punya riwayat sesi. |
| **Batch 8** | `fix/audit-8-pwa-s11-cleanup` (**SELESAI**) | `P1-15` (`app/manifest.ts`, ikon PWA 192/512, `viewportFit: "cover"`, `not-found.tsx`, `error.tsx`, `global-error.tsx`), `P2-08` (`min-h-11` di `/privasi`, safe-area dock S2), `P2-09` (ADR hapus `sqlalchemy`/`asyncpg`, perbaiki `reminders.yml`), `P2-07` (`audit_logs` untuk aksi sensitif), `P3-01`/`P3-05`/`P3-07` (`.gitignore` `apps/web/AGENTS.md`, hapus 4 gambar yatim & dead code, konsistensi `Makefile`/CI) | PWA installable, halaman galat profesional, dan repo bersih total — siap langsung masuk **Fase 9 (Deploy Publik)**! |
