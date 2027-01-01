# ADR 0019 — Panel Admin Internal Tim INTERNSYNC (Operasional Zero-PII)

- **Tanggal:** 2026-12-31
- **Status:** Diterima & Diimplementasikan (Terverifikasi di `docs/21-admin-internal-tim.md` & dipoles di `docs/23-admin-production-ops.md`)
- **Tingkat Perubahan (`docs/14`):** Tingkat B–C (Penambahan peran operasional internal tim tanpa mengubah aktor produk mahasiswa & Aturan Emas)
- **Terkait:** Keputusan D2 (`docs/00-ringkasan-proyek.md`), Aturan Emas #1–#7 (`AGENTS.md`), `docs/08-keamanan-privasi.md`, `docs/21-admin-internal-tim.md`

## Konteks
INTERNSYNC memiliki katalog lowongan terkurasi (`opportunity_feed`), telemetri biaya/kuota AI (`llm_usage`), umpan balik anonim (`feedback`), peta koreksi ekstraksi (`extraction_corrections`), antrean pengingat (`reminders`), serta log audit (`audit_logs`). Hingga saat ini, seluruh pemeliharaan katalog dan pemantauan kesehatan sistem hanya dapat dilakukan lewat SQL/Supabase Dashboard sehingga menghambat anggota tim non-teknis (misalnya kurasi lowongan rutin dan penyusunan laporan evaluasi PKM-KI).

Di sisi lain, Keputusan Terkunci D2 dan klaim privasi PKM-KI mewajibkan tidak adanya pihak kampus/fakultas di dalam sistem serta perlindungan penuh terhadap data pribadi mahasiswa (profil, IPK, CV, poster, catatan lamaran, dan transkrip wawancara).

## Keputusan
1. **Mempertahankan Keputusan D2 secara mutlak:** tidak ada peran admin kampus, staf prodi, atau fakultas. Satu-satunya aktor produk tetap mahasiswa.
2. **Menambahkan Panel Admin Internal khusus Tim INTERNSYNC (`/admin`) berprinsip Zero-PII:**
   - **Otorisasi ketat berbasis server:** peran hanya disimpan di Supabase Auth `app_metadata.role = "admin"` (read-only bagi client SDK, hanya bisa ditetapkan lewat `service_role` / CLI server). Kedua sisi memverifikasi peran secara independen: server layout Next.js (`/admin/layout.tsx`) dan dependency FastAPI `require_admin_user` (`/v1/admin/*`) menggunakan JWT terverifikasi JWKS.
   - **Batas Zero-PII tidak bisa ditawar:** seluruh endpoint `/v1/admin/*` **hanya** mengembalikan metrik agregat anonim, status runtime sistem, katalog publik (`opportunity_feed`), umpan balik tanpa identitas (`feedback` tanpa `user_id`/`email`, teks catatan melewati redaksi PII), frekuensi nama bidang terkoreksi (`extraction_corrections.field`), status antrean `reminders` tanpa email, dan `audit_logs` non-PII.
   - **Amandemen 2027-01-01 (Pertumbuhan, Rapor Bulanan & Live Presence — `docs/24`):**
     - Fungsi RPC `SECURITY DEFINER` (`service_role` only) diperbolehkan menghitung **statistik agregat murni (`COUNT`, `GROUP BY`)** dari `auth.users` (mengecualikan akun `admin`, hanya `created_at` & `last_sign_in_at`) dan `profiles` (hanya status kelengkapan profil serta agregat top prodi, bucket semester, keterampilan, dan minat untuk *Supply-Demand Gap*). **Nol baris individu**, **nol email/nama/IPK per orang**, dan **nol kata sandi/hash kata sandi** yang pernah keluar dari database ke API admin.
     - Monitor pengunjung aktif real-time (`public.active_presence`) hanya menyimpan hash sesi tab sementara, *daily rotating fingerprint* non-reversibel untuk deduplikasi multi-tab, boolean status login, serta *whitelist* grup rute (tanpa `user_id`, IP, *User-Agent*, maupun ID/slug dinamis).
   - **Daftar hitam mutlak:** panel admin **dilarang** menampilkan baris/data individu mahasiswa (`profiles` per orang, email/nama/IPK individu, kata sandi/hash), `postings.source_text`, `applications.notes`, `practice_turns`, `eligibility_runs.profile_snapshot`, objek bucket `posters`, maupun API key/secret.
   - **Tanpa dependensi baru (Aturan Emas #6):** seluruh visualisasi data memakai komponen SVG ringan dan token resmi `design/tokens.css`.
3. **Setiap mutasi admin** (tambah/edit/arsip lowongan, bersihkan loker kedaluwarsa, bersihkan cache pencarian) wajib mencatat entri non-PII ke `public.audit_logs`.

## Konsekuensi
- **Operasional tim jauh lebih cepat:** anggota tim kurator dapat mengelola katalog Eksplor Magang (termasuk bantuan draf otomatis dari engine ekstraksi) dan memantau kualitas AI langsung dari antarmuka aman tanpa akses SQL langsung.
- **Klaim privasi PKM-KI tetap utuh:** panel admin dibuktikan secara otomatis lewat tes unit anti-kebocoran PII (`Zero-PII contract test`) dan tes otorisasi (`401`/`403` untuk pengguna mahasiswa biasa).
- **Perawatan akses:** penambahan atau pencabutan hak admin tim dilakukan melalui skrip CLI server-only (`apps/api/scripts/set_admin_role.py`) dengan `SUPABASE_SERVICE_ROLE_KEY`.
