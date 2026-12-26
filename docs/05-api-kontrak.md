# 05 — Kontrak API (FastAPI)

Awalan `/v1`. OpenAPI otomatis di `/openapi.json`; klien TypeScript dibangkitkan dengan `openapi-typescript`. Semua respons JSON, UTF-8.

## 1. Umum
- **Auth:** `Authorization: Bearer <supabase jwt>`. Pengecualian: `POST /v1/extractions` mode tamu (tanpa JWT, hasil tidak disimpan, batas laju lebih ketat) dan `GET /healthz`. Tanpa header Authorization pada `POST /v1/extractions` → pengguna tamu anonim; header Bearer yang rusak/kedaluwarsa tetap `401 unauthorized` (tidak turun diam-diam menjadi tamu).
- **Galat:** `application/problem+json`: `{type, title, status, code, detail, request_id}`. `code` stabil dan dipetakan ke teks Indonesia di klien.
- **Kode galat:** `validation_error` 422, `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `payload_too_large` 413, `rate_limited` 429, `link_unreadable` 422, `not_a_posting` 422, `llm_unavailable` 502, `budget_exhausted` 503 (jatuh ke Tier 1–2), `internal_error` 500.
- **Idempotensi:** header `Idempotency-Key` untuk POST mahal (ekstraksi, sesi latihan).
- **Laju:** tamu 5/jam/IP; masuk 30/jam/pengguna untuk ekstraksi; konfirmasi 30/jam; kelayakan 60/jam; peta persiapan 60/jam; ekspor data 12/jam; hapus akun 6/jam; berhenti berlangganan email 30/jam/IP; latihan 10 sesi/hari (Fase 8). Kelebihan → `429 rate_limited` dengan `request_id`. **[Default, setel ulang]**
- **Batas input:** teks ≤ 30.000 karakter, gambar ≤ 5 MB, tipe diverifikasi.

## 2. Ekstraksi
### `POST /v1/extractions`
```json
{ "doc_kind": "lowongan", "source_type": "text", "text": "PR Intern ...", "url": null, "image_path": null, "save": true }
```
Respons 200 (teks/tautan, sinkron) atau 202 (gambar, polling):
```json
{ "id": "uuid", "status": "needs_review", "pipeline_version": "r3+ner:none+llm:x+p:ab12",
  "cost_usd": 0.0012, "latency_ms": 4200,
  "result": {
    "position": {"value": "PR Intern", "status": "ditemukan", "confidence": 0.97,
                 "evidence": [{"quote": "PR Intern", "start": 0, "end": 9}]},
    "min_semester": {"value": 5, "status": "ditemukan", "confidence": 0.95, "evidence": [{"quote": "semester 5 ke atas", "start": 41, "end": 59}]},
    "deadline": {"value": null, "status": "tidak_disebutkan", "confidence": 1.0, "evidence": []}
  } }
```
Skema lengkap: `schema/extraction.schema.json` (lowongan) dan `schema/guide.schema.json` (panduan).

**Panduan (`doc_kind: "panduan"`)**: hanya Tier 3 (LLM), karena panduan tidak punya pola tetap. `result` berbentuk `{ "title": string|null, "steps": [ { "title", "description", "kind": "dokumen|persetujuan|pelaporan|lainnya", "lead_time_days", "documents": [], "evidence": [{quote, start, end}] } ] }`, maksimal 20 langkah. Langkah yang kutipannya tidak ada di teks dibuang (persis atau fuzzy ≥ 90), langkah kembar digabung, `documents` dinormalisasi. `pipeline_version` = `0.1.0-guide`. Tanpa LLM (kunci kosong atau anggaran habis) → `502 llm_unavailable` dengan pesan "Panduan hanya bisa dibaca dengan AI"; panduan tidak punya jalur Tier 1–2. Cache ekstraksi dipisah per `doc_kind`, jadi teks yang sama bisa dibaca sebagai lowongan dan sebagai panduan. Hasil panduan tidak dikonfirmasi menjadi `postings`; langkah yang dipilih pengguna menjadi `tasks` ber-`source='guide'` (Fase 5.3–5.4).
### `GET /v1/extractions/{id}`
Status dan hasil. Untuk polling poster: `status` ∈ `queued|running|needs_review|failed`.
### `POST /v1/extractions/{id}/confirm`
```json
{ "corrections": [ { "field": "deadline", "new_value": "2026-11-20" } ], "job_type": "mandiri",
  "source_text": "PR Intern ..." }
```
Membuat `postings` dan mencatat `extraction_corrections`; status ekstraksi menjadi `confirmed`. Respons `{ "posting_id": "uuid" }`. Sudah dikonfirmasi → `409 conflict`; bukan milik pengguna → `404 not_found`.
- `source_text` **opsional**: hanya disimpan ke `postings.source_text` bila consent `store_posting_text` terakhir bernilai `true` **dan** hash teks cocok dengan ekstraksi (`text_hash`); teks yang tidak cocok → `422 validation_error`. Tanpa consent, teks diabaikan (tidak disimpan).
- Nilai koreksi divalidasi terhadap tipe bidang di `schema/extraction.schema.json` (bidang tak dikenal, tipe salah, atau `deadline`/`start_date` bukan `YYYY-MM-DD` → `422 validation_error`).

### `POST /v1/extractions/confirm` (khusus tamu)
Tanpa akun, `POST /v1/extractions` mengembalikan `ticket` (JWT HS256 `aud="guest-extraction"`, kedaluwarsa 60 menit, maks 64 KB, memuat hasil ekstraksi + `text_hash` + `pipeline_version`) alih-alih `id`; tidak ada baris database. Setelah pengguna masuk, klien mengirim:
```json
{ "ticket": "<jwt>", "corrections": [ { "field": "deadline", "new_value": "2026-11-20" } ], "job_type": "mandiri" }
```
Server memverifikasi Bearer JWT Supabase (tiket tamu sebagai Bearer → `401`, harus pengguna sungguhan) + tiket, menerapkan koreksi, memvalidasi ulang terhadap `schema/extraction.schema.json`, lalu menulis `extractions` (`confirmed`, `user_id` NOT NULL), `extraction_corrections`, dan `postings` dalam satu transaksi (fungsi Postgres `confirm_extraction`, migrasi `20261217120000`). Respons `{ "posting_id": "uuid" }`. Tiket palsu/kedaluwarsa → `unauthorized`; tiket lama tanpa `text_hash` → `validation_error`.

## 3. Kelayakan dan rencana
### `POST /v1/postings/{id}/eligibility`
Membaca profil (server), menjalankan mesin deterministik, menyimpan `eligibility_runs` (append-only, `profile_snapshot` tanpa nama/kampus). Wajib pengguna (tamu → 401 `unauthorized`); lowongan milik pengguna lain → 404 `not_found`; `requirements` rusak → 422 `validation_error`.
```json
{ "run_id": "uuid", "posting_id": "uuid",
  "overall": "perlu_verifikasi", "skill_score": 0.62, "engine_version": "e1",
  "criteria": [
    {"criterion": "min_semester", "kind": "hard", "status": "pass", "requirement": "semester 5 ke atas",
     "profile_value": "6", "reason_code": "semester_ok", "action_code": null},
    {"criterion": "document:portofolio", "kind": "hard", "status": "fail", "requirement": "",
     "profile_value": "", "reason_code": "doc_missing", "action_code": "make_portfolio"} ],
  "skill_breakdown": [{"skill": "canva", "weight": 0.5, "match": 1.0, "via": "exact"}] }
```
Teks Indonesia untuk `reason_code`/`action_code`/`overall` tidak dikirim API; web mengambilnya dari `copy/eligibility.json` (docs/10 4.4). Profil belum ada → profil kosong → `perlu_verifikasi` dengan `profile_missing`. `documents_owned` `null` = belum diisi (`unknown`), `[]` = eksplisit tidak punya (`fail`).
### `POST /v1/postings/{id}/plan`
```json
{ "job_type": "mandiri", "guide_extraction_id": null, "guide_step_indexes": null, "regenerate": false }
```
Membuat/memperbarui `applications` (bila belum ada) dan `tasks`. Respons: daftar tugas dengan `due_date`, `source`, `urgent`.
- Wajib pengguna (tamu → `401 unauthorized`); lowongan pengguna lain → `404 not_found`; `guide_extraction_id` bukan panduan milik pengguna → `404 not_found`; `job_type` di luar 4 nilai → `422 validation_error`.
- `job_type` opsional: bila diisi, hanya dipakai untuk regenerasi (tidak mengubah `postings.job_type`); default dari posting.
- `guide_extraction_id` opsional: langkah panduan menjadi tugas `source='guide'`; `guide_step_indexes` (opsional, indeks 0-based) membatasi hanya langkah yang dipilih pengguna. Setelah langkahnya tersimpan sebagai tugas, baris `extractions` panduan itu dihapus — teks panduan tidak disimpan.
- `regenerate=false` dan sudah ada tugas → daftar yang tersimpan dikembalikan apa adanya (tanpa menyentuh DB).
- `regenerate=true` → jalankan `plan/generator.py` memakai hasil kelayakan terakhir (`eligibility_runs` terbaru; bila belum ada, evaluasi profil saat itu tanpa menyimpan run), lalu: baris `source='user'` dan `status='done'` tidak disentuh; baris lain yang kuncinya tidak ada lagi dihapus; sisanya di-`upsert` pada `(application_id, template_key)`.
- Respons:
```json
{ "application_id": "uuid", "posting_id": "uuid", "deadline": "2026-11-20",
  "tasks": [ { "id": "uuid", "title": "Rapikan CV", "description": "…", "due_date": "2026-11-13",
               "status": "todo", "source": "template", "template_key": "siapkan_cv",
               "sort_order": 0, "urgent": false } ] }
```
`urgent` dihitung saat respons (`due_date < hari ini + 3`), bukan kolom DB.

## 4. Profil dan data
- `GET /v1/me/export` (Bearer pengguna; tamu → `401 unauthorized`; batas laju `12/jam`) → arsip JSON satu berkas dengan header `Content-Disposition: attachment; filename="internsync-export-YYYY-MM-DD.json"`:
```json
{ "schema_version": 1, "exported_at": "…", "account": { "user_id": "…", "email": "…" },
  "data": { "profile": {…}|null, "consents": [...], "postings": [...], "extractions": [...],
            "extraction_corrections": [...], "eligibility_runs": [...], "applications": [...],
            "tasks": [...], "reminders": [...], "practice_sessions": [...], "practice_turns": [...] } }
```
Setiap tabel diambil dengan `user_id = pengguna` dan urutan tetap (`created_at` naik; posting `confirmed_at`, tugas `sort_order`, pengingat `send_on`, sesi latihan `started_at`); `llm_usage`, `audit_logs`, `feedback` (tanpa data pribadi) sengaja tidak ikut. Baris milik pengguna lain tidak pernah ikut (`403`/`404` bukan bagian alur — semua kueri difilter `user_id`).
- `DELETE /v1/me` (Bearer pengguna; tamu → `401 unauthorized`; batas laju `6/jam`): wajib header `X-Confirm-Delete: true` (tanpa header atau nilai lain → `400 bad_request` judul "Konfirmasi diperlukan"; UI meminta pengguna mengetik `HAPUS` lebih dulu). Menghapus `auth.users` lewat Supabase Admin API (GoTrue `DELETE /auth/v1/admin/users/{id}`); FK `on delete cascade` menghapus `profiles`, `consents`, `extractions`, `extraction_corrections`, `postings`, `eligibility_runs`, `applications`, `tasks`, `reminders`, `practice_sessions`, `practice_turns`. Respons `200 { "deleted": true }`; idempoten (GoTrue `404` untuk pengguna yang sudah tidak ada tetap dianggap sukses). Setelah sukses UI keluar dari sesi lokal lalu kembali ke beranda.
CRUD profil, aplikasi, tugas, consent: langsung via Supabase (bukan endpoint FastAPI).

## 5. Ruang Latihan
Semua endpoint wajib Bearer pengguna (`401 unauthorized` untuk tamu), menolak bidang tak dikenal/audio (`extra="forbid"` → `422`), dan tidak pernah membaca tabel `profiles`.
### `POST /v1/practice/sessions`
Batas laju: `10/hari` (diperiksa di DB dan rate limiter; sesi ke-11 dalam satu hari UTC → `429 rate_limited`).
```json
{ "scenario": "sidang", "style": "standar", "posting_id": null, "store_transcript": false }
```
→ `{ "session_id": "uuid", "scenario": "sidang", "style": "standar", "persona": {"name": "Dosen penguji", "voice": "id-ID"}, "first_question": "…", "store_transcript": false }`
- Bila `posting_id` diisi dan bukan milik pengguna → `404 not_found`; bila milik pengguna dan `scenario="wawancara"`, bank 3 pertanyaan disesuaikan dengan posisi & keterampilan wajib lowongan.
- Gerbang ganda persetujuan (`C19`): `store_transcript` efektif menjadi `true` **hanya** bila permintaan `store_transcript: true` **dan** baris `consents` terbaru untuk `store_practice_transcript` bernilai `granted=true`. Bila tidak, `practice_turns` tidak pernah ditulis (0 baris).
### `POST /v1/practice/sessions/{id}/turns` (SSE)
Batas laju: `120/jam`. Sesi bukan milik pengguna → `404 not_found`; sesi sudah selesai → `409 conflict`; anggaran AI harian penuh → `503 budget_exhausted` (dikembalikan sebagai `application/problem+json` sebelum stream dibuka).
Masukan: `{ "transcript": "…", "metrics": {"wpm": 128, "pauses": 6, "fillers": 9, "duration_s": 42} }`.
Aliran `text/event-stream`: event `token` (`{"text": "…"}`), diikuti event `done` (`{ "question": "…", "turn": 2, "finished": false }`). Setiap pemanggilan LLM dicatat ke `llm_usage` (`kind='dialog'`).
### `POST /v1/practice/sessions/{id}/finish`
Batas laju: `30/jam`. Idempoten (memanggil ulang pada sesi yang sudah selesai mengembalikan `summary` tersimpan). Menjalankan rubrik berskema (`schema/rubric.schema.json`, `kind='rubric'`) + agregasi metrik penyampaian, menyimpan `ended_at` dan `summary` di `practice_sessions`, lalu langsung menghapus konteks transkrip sementara dari memori server.
→ `{ "session_id": "uuid", "summary": {"tempo": {"avg_wpm": 128.0, "min_wpm": 128.0, "max_wpm": 128.0, "status": "ideal"}, "fillers": {"total": 9, "per_minute": 12.86}, "pauses": {"total": 6, "avg_per_turn": 6.0}, "duration_total_s": 42.0, "turns_answered": 1, "structure": {"scenario": "sidang", "score": 2, "of": 4, "parts": [...], "notes": "…"}, "advice": "…"} }`

## 6. Internal
- `POST /internal/cron/reminders` (header `x-cron-secret`): memilih `reminders` jatuh tempo (`send_on <= hari ini`, `sent_at` kosong, lamaran berstatus `saved`/`preparing`/`ready`, consent `reminders` aktif), mengirim satu email per `(lamaran, jenis)` lewat Resend (atau `FakeSender` bila `EMAIL_PROVIDER=fake`), menandai `sent_at` (galat dicatat di `error` dan dicoba lagi). Respons `{ "sent": n, "failed": n, "skipped": n }`. Idempoten; `401 unauthorized` bila header salah, `503` bila email belum dikonfigurasi.
- `GET /v1/email/unsubscribe?token=…`: tautan bertanda tangan HMAC-SHA256 (`EMAIL_UNSUBSCRIBE_SECRET` atau `CRON_SHARED_SECRET`) dari email pengingat; menulis `consents(purpose='reminders', granted=false, policy_version='v1')` dan halaman HTML Indonesia. Token tidak sah → `400`.
- Baris `reminders` (d7/d3/d1, `send_on = deadline − n`) dibuat/dihapus otomatis oleh trigger `trg_applications_sync_reminders` dan `trg_consents_sync_reminders` (migrasi `20261221120000_reminders_sync.sql`).
- Penjadwal: `.github/workflows/reminders.yml` (harian 01:00 UTC, `vars.API_PUBLIC_URL` + `secrets.CRON_SHARED_SECRET`; dilewati bila belum diatur) atau `pg_cron` + `pg_net` (komentar di `20261215100507_init.sql`).
- `GET /healthz`, `GET /readyz`.

## 7. Aturan implementasi
- Validasi dengan Pydantic v2; model di `apps/api/app/schemas/`.
- Tidak ada rahasia atau data pribadi di log. Sertakan `request_id`.
- Setiap pemanggilan LLM melewati `usage_service` (batas biaya dan pencatatan).
- Tes kontrak: respons divalidasi terhadap skema JSON di `schema/`.
