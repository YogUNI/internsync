# 0005 — Mode tamu memakai tiket ekstraksi stateless (tanpa baris DB)

- Tanggal: 2026-12-16
- Status: diputuskan
- Konteks: `docs/01` F6 dan `docs/11` B3 menjanjikan hasil tamu "tidak disimpan di server", tetapi
  `extractions.user_id` dibuat nullable dengan komentar "null untuk mode tamu", sehingga janji privasi
  dan skema saling bertentangan. Tamu tetap perlu meninjau dan mengoreksi hasil (F2) lalu menyimpannya
  setelah masuk akun. Poster memerlukan bucket `posters/<user_id>/…` sehingga tidak mungkin untuk tamu.
- Opsi yang dipertimbangkan:
  - A. Baris `extractions` dengan `user_id NULL` — melanggar janji "tidak disimpan", RLS rumit, perlu cron
    pembersih, cache `text_hash` lintas pengguna berisiko.
  - B. Penyimpanan sementara di server (memori/Redis, TTL 1 jam) — tetap "disimpan di server", hilang saat
    restart, menambah dependensi dan asumsi satu instance.
  - C. Supabase anonymous auth — memberi `user_id` asli, tetapi hasil tamu tersimpan (janji privasi berubah),
    baris `auth.users` anonim menumpuk, dan alur anonim→email menambah kompleksitas (perubahan tingkat C).
  - D. **Tiket stateless**: hasil dikembalikan bersama JWT HS256 berumur 60 menit; tidak ada baris DB untuk
    tamu; konfirmasi setelah login membuat baris `extractions` + `extraction_corrections` + `postings`.
- Keputusan: **Opsi D**. `POST /v1/extractions` tanpa JWT mengembalikan `ticket` (bukan `id`); endpoint baru
  `POST /v1/extractions/confirm` (Bearer JWT) memverifikasi tiket (`aud="guest-extraction"`, `exp`,
  `HS256`, ukuran maks 64 KB), menerapkan koreksi, memvalidasi ulang terhadap `schema/extraction.schema.json`,
  lalu menulis baris dalam satu transaksi. `extractions.user_id` menjadi `NOT NULL`.
- Alasan: memenuhi janji privasi tanpa menyimpan apa pun untuk tamu, tanpa cron pembersih, tanpa dependensi
  baru (PyJWT sudah ada), dan RLS tetap sederhana (`user_id = auth.uid()`).
- Konsekuensi:
  - Tiket disimpan di `sessionStorage` (per tab); tautan magic link di tab baru tidak kehilangan tiket karena
    tab asal tetap hidup dan melihat sesi lewat cookie Supabase. Jika tab ditutup, pengguna menempel ulang.
  - Poster/gambar untuk tamu ditolak dengan pesan ramah; poster tersedia setelah login.
  - Cache ekstraksi hanya per pengguna (`user_id + text_hash`); tamu tanpa cache, dilindungi rate limit
    5/jam/IP dan batas biaya harian.
  - Bobot soft `pengalaman 0.1` dihapus (`docs/03` §4) karena profil tidak memiliki field itu; bobot menjadi
    wajib 0.5, nilai tambah 0.2, minat bidang 0.2, dinormalisasi `Σw·s/Σw`.
  - Migrasi `0002` mengubah `extractions.user_id` menjadi `NOT NULL` + indeks `(user_id, text_hash)`.
- Dokumen yang diperbarui: `docs/01`, `docs/02`, `docs/03`, `docs/04`, `docs/05`, `docs/08`, `docs/11`,
  `schema/001_init.sql`, `CHANGELOG.md`.