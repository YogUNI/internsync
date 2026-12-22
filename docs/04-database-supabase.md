# 04 — Database dan Supabase

Skema lengkap: `schema/001_init.sql` (jadikan migrasi pertama). Dokumen ini menjelaskan alasan dan cara kerja.

## 1. Prinsip
- Semua data pengguna memakai `user_id` dan **RLS aktif**. Klien (anon key) hanya melihat miliknya sendiri.
- Tabel hasil engine (`extractions`, `postings`, `eligibility_runs`, `practice_*`) **hanya ditulis oleh API** dengan service role. Klien hanya boleh membaca (dan memperbarui beberapa kolom aman seperti `postings.archived`).
- **Mode tamu tidak menulis baris apa pun** (ADR 0005): hasil dikembalikan sebagai tiket JWT dan baris `extractions` baru dibuat saat konfirmasi setelah login. `extractions.user_id` **NOT NULL**.
- **Tidak ada tabel kampus.** Nama universitas dan program studi adalah teks bebas di `profiles`.
- Teks mentah lowongan tidak disimpan. `extractions.text_hash` dipakai untuk cache. `postings.source_text` hanya terisi bila ada persetujuan `store_posting_text`.
- Hapus akun = hapus `auth.users` → semua tabel terhapus berjenjang (`on delete cascade`).

## 2. Tabel
| Tabel | Isi | Ditulis oleh |
|---|---|---|
| `profiles` | Profil akademik minimal (satu per pengguna) | Klien (RLS) |
| `consents` | Riwayat persetujuan per tujuan dan versi kebijakan | Klien (insert) |
| `extractions` | Satu kali proses baca dokumen (lowongan atau panduan), hasil JSON, versi pipeline, biaya, latensi | API |
| `extraction_corrections` | Jejak koreksi pengguna per bidang | API |
| `postings` | Lowongan terkonfirmasi beserta persyaratan | API |
| `eligibility_runs` | Hasil kelayakan beserta snapshot profil dan versi mesin | API |
| `applications` | Kartu di papan (status, catatan, tenggat) | Klien (RLS) |
| `tasks` | Tugas persiapan (`source`: template, gap, guide, user) | Klien (RLS) dan API |
| `reminders` | Jadwal pengingat H-7, H-3, H-1 | API/cron |
| `practice_sessions`, `practice_turns` | Sesi latihan; transkrip hanya bila disetujui | API |
| `llm_usage` | Pencatatan token dan biaya | API |
| `feedback` | Umpan balik membantu/tidak | Klien (insert) |
| `audit_logs` | Jejak tindakan tanpa data pribadi | API |

## 3. Status dan transisi
- `extractions.status`: `queued → running → needs_review → confirmed`; `running → failed`; `failed → queued` (ulang).
- `applications.status`: `saved → preparing → ready → applied → interview → result`; `withdrawn` dari status mana pun sebelum `result`. Validasi di klien dan di trigger/CHECK sisi API.
- `tasks.status`: `todo → doing → done`.

## 4. Autentikasi
- Supabase Auth, metode default: **magic link email** (tanpa kata sandi). Opsional: Google. **[Default]**
- Next.js memakai `@supabase/ssr`. Sesi di cookie. Token (JWT) dikirim ke FastAPI sebagai `Authorization: Bearer`.
- FastAPI memverifikasi JWT lewat JWKS proyek Supabase (atau secret lama), memeriksa `aud`, `exp`, dan mengambil `sub` sebagai `user_id`.
- Pembuatan baris `profiles`: lewat trigger `auth.users` insert atau saat pertama kali membuka onboarding. **[Default]** saat onboarding (upsert).

## 5. Storage
Bucket privat `posters`, jalur `posters/<user_id>/<uuid>.<ext>`. Unggah dengan signed URL; API membaca dengan service role. Objek dihapus setelah analisis; cron membersihkan sisa > 1 jam. Batas: 5 MB, tipe `image/png|jpeg|webp`.

## 6. Alur kerja migrasi (Supabase CLI)
```
supabase init                          # menulis supabase/config.jsonc (CLI v3)
supabase start                         # stack lokal (Docker)
supabase migration new init            # lalu isi dari schema/001_init.sql
supabase db reset                      # terapkan migrasi + seed lokal (supabase/seed.sql)
supabase gen types typescript > apps/web/lib/supabase/database.types.ts
supabase link --project-ref <ref>      # sekali
supabase db push --yes --remote        # ke proyek jarak jauh (CLI v3)
```
Aturan: satu perubahan skema = satu file migrasi baru; jangan edit migrasi yang sudah di-push. Setelah migrasi, regenerasi tipe TypeScript.

Migrasi saat ini: `20261215100507_init.sql`, `20261216011747_extractions_user_not_null.sql` (indeks cache per pengguna), `20261217120000_confirm_extraction.sql` (fungsi `public.confirm_extraction(...)` yang menulis `extractions`, `extraction_corrections`, `postings` dalam satu transaksi; hanya `service_role` yang boleh mengeksekusi), `20261220094500_tasks_unique_template_key.sql` (indeks unik `tasks (application_id, template_key)` sebagai arbiter `ON CONFLICT` untuk peta persiapan; `template_key` NULL milik tugas pengguna tidak dibatasi karena NULL tidak pernah sama dengan NULL), dan `20261221093000_application_status_guard.sql` (fungsi `public.application_can_move(text, text)` + trigger `trg_applications_status_guard` yang menolak transisi status lamaran selain maju satu langkah atau `withdrawn` sebelum `result`; error `23514`), serta `20261221120000_reminders_sync.sql` (fungsi `public.sync_reminders(uuid)` + `reminders_consent_granted(uuid)` dan trigger `trg_applications_sync_reminders`/`trg_consents_sync_reminders` yang membuat dan menghapus baris `reminders` d7/d3/d1 mengikuti tenggat, status, dan consent `reminders`).

Catatan CLI v3: `supabase init` menulis `supabase/config.jsonc` (kunci email lokal `local_smtp`, UI email Mailpit di `http://127.0.0.1:54324`); perintah DB default ke stack lokal dan `--remote` untuk proyek hosted; flag `--local` pada `gen types` sudah usang. Stack lokal menyajikan JWKS ES256 di `/auth/v1/.well-known/jwks.json` dan menerbitkan kunci baru `sb_publishable_…` / `sb_secret_…` (variabel env lama tetap dipakai, lihat `02` §6).

## 7. Seed lokal (`supabase/seed.sql`)
Satu pengguna uji (`uji@internsync.test`, kata sandi lokal `password123` — hanya untuk dev), profil contoh, dua posting contoh, satu aplikasi dengan dua tugas, satu consent pengingat. Jangan memakai data pribadi nyata. Kolom token GoTrue (`confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change`) wajib diisi string kosong, bukan NULL — GoTrue memindainya sebagai string dan mengembalikan 500 saat OTP bila NULL.

## 8. Retensi dan privasi data
- Poster: ≤ 1 jam. Teks lowongan mentah: tidak disimpan. Rekaman suara: tidak disimpan.
- `llm_usage` dan `audit_logs`: tanpa data pribadi; simpan 90 hari lalu ringkas.
- Backup: harian bawaan Supabase; uji pemulihan sebelum produksi. **[Cek paket Supabase yang dipakai]**

## 9. Performa
Indeks sudah ada pada kolom penyaring umum. Gunakan `select ... limit` dan paginasi untuk daftar. Pooler: pakai session pooler untuk FastAPI, atau transaction pooler dengan `statement_cache_size=0` (asyncpg).

## 10. Hal yang diuji
Tes RLS: pengguna A tidak bisa membaca/menulis data pengguna B pada setiap tabel (tes otomatis dengan dua JWT berbeda). Tes hapus akun: tidak ada baris tersisa. Tes cron pengingat: tidak ada pengiriman ganda (`unique (application_id, kind)`).
