# ADR 0014 — Pembaca CV PDF 100% Lokal di Browser (`pdfjs-dist`) & Kolom `profiles.experiences`

- **Tanggal:** 2026-12-27
- **Status:** Diterima
- **Terkait:** Aturan Emas #3 (`AGENTS.md`), `docs/04-database-supabase.md`, `docs/06-ui-ux-desain.md`, `docs/08-keamanan-privasi.md`

## Konteks
Mahasiswa sering merasa berat mengisi formulir profil secara manual satu per satu (program studi, semester, IPK, keterampilan, minat, dokumen, serta riwayat pengalaman/proyek). Mengirim berkas CV mentah ke API LLM eksternal melanggar **Aturan Emas #3** (*profil pengguna tidak pernah dikirim ke penyedia AI*) dan berisiko terhadap privasi UU PDP karena CV memuat data pribadi sensitif (nama lengkap, nomor telepon, email, alamat, NIM, foto).

## Keputusan
1. Menambahkan dependensi `pdfjs-dist` pada `apps/web` untuk mengekstrak teks PDF CV **100% di sisi browser (client-side)** dengan worker lokal statis (`/pdf.worker.min.mjs`) dan pemuatan malas (`dynamic import()`). Berkas PDF tidak pernah diunggah ke server, tidak disimpan di Storage/DB, dan tidak pernah dikirim ke penyedia AI eksternal.
2. Membangun parser deterministik lokal (`apps/web/lib/profile/cv-parser.ts`) yang mencocokkan teks CV terhadap taksonomi keterampilan (`apps/web/lib/data/skills.json`), pola program studi Indonesia/Inggris, IPK, semester/tingkat akhir, dokumen, serta ringkasan pengalaman/proyek — sambil sengaja mengabaikan identitas sensitif (nama, telepon, email, alamat, NIK/NIM).
3. Menambahkan kolom opsional `profiles.experiences jsonb not null default '[]'::jsonb` (maksimal 12 entri, array objek `{title, organization, period, highlight}`) melalui migrasi `20261227120000_profile_experiences.sql` dan menyertakannya pada `GET /v1/me/export`.
4. Menambahkan `worker-src 'self' blob:` pada CSP (`apps/web/lib/security-headers.ts`) agar worker PDF lokal berjalan tanpa CDN eksternal.

## Konsekuensi
- **Privasi-by-Design:** 0 byte berkas CV keluar dari perangkat mahasiswa; patuh penuh pada Aturan Emas #1 (kelayakan tetap deterministik) dan #3 (profil tak pernah ke LLM).
- **Kinerja:** Karena `pdfjs-dist` dimuat lewat `dynamic import()`, ukuran bundel awal halaman tidak bertambah.
- **Batasan jujur:** PDF hasil pindai gambar murni (tanpa layer teks) tidak dapat diekstrak oleh `pdfjs-dist`; UI menampilkan pesan ramah untuk mengekspor PDF teks atau mengisi manual.
