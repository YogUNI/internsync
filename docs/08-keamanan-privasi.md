# 08 — Keamanan dan Privasi

## 1. Data dan klasifikasi
| Data | Kelas | Perlakuan |
|---|---|---|
| Email, profil akademik, IPK, pengalaman ringkas | Pribadi | Disimpan; RLS; ekspor dan hapus |
| Berkas CV PDF (bila diimpor) | Sensitif | **Tidak pernah diunggah ke server atau dikirim ke AI**; diekstrak 100% lokal di browser (`pdfjs-dist`, ADR 0014) lalu langsung dibuang dari memori |
| Teks lowongan publik | Publik | Tidak disimpan kecuali persetujuan |
| Teks jawaban latihan | Pribadi | Tidak disimpan kecuali persetujuan |
| Suara | Sensitif | Tidak disimpan; diproses di perangkat (atau dihapus segera bila ASR server) |
| Poster | Publik/campuran | Hapus ≤ 1 jam |

## 2. Prinsip
Minimisasi data · profil tidak pernah ke penyedia AI · berkas CV PDF dibaca 100% lokal di browser tanpa unggahan server atau LLM (ADR 0014) · persetujuan per tujuan dan dapat dicabut · transparansi ("Data apa yang dikirim ke AI") · tiket tamu hanya di browser (kedaluwarsa 60 menit, tanpa baris server; ADR 0005) · penghapusan akun menyeluruh.

## 3. Kontrol teknis
- **Auth/otorisasi:** Supabase Auth; JWT diverifikasi di API (JWKS); RLS di semua tabel pengguna; service role hanya di server.
- **Input:** validasi Pydantic/Zod, batas ukuran, tipe MIME diverifikasi (magic bytes), batas laju per IP dan pengguna.
- **SSRF (fitur tautan):** hanya http/https; resolve DNS lalu tolak IP privat/loopback/link-local/metadata cloud; batas redirect 3 dan waktu 10 dtk; jangan teruskan header/cookie pengguna.
- **Web:** HTTPS dan HSTS (`max-age=31536000; includeSubDomains`); header keamanan di `apps/web/next.config.ts` (CSP dengan `frame-ancestors 'none'`, `object-src 'none'`, `connect-src` terbatas ke origin Supabase & API, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` dengan `microphone=(self)`, `poweredByHeader: false`); cookie `Secure; HttpOnly; SameSite=Lax` (sesi browser `@supabase/ssr` memakai `SameSite=Lax` + `Secure` di HTTPS); CORS API dibatasi ke `ALLOWED_ORIGINS` (tanpa wildcard `*`) serta respons API menyertakan `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.
- **Rahasia:** hanya di env/secret manager; tidak di repo; rotasi bila bocor; `.env.example` tanpa nilai.
- **Log:** terstruktur JSON (`structlog`, `apps/api/app/logging.py`), processor `scrub_pii` meredaksi kunci sensitif (`email`, `authorization`, `token`, `secret`, `source_text`, `transcript`, `profile`, dll.) dan pola email/JWT/telepon/NIK; `RequestIdMiddleware` mensanitasi `x-request-id` (`[A-Za-z0-9._-]`, maks 64) dan mencatat `http_request` hanya dengan `path` tanpa query string; `uvicorn.access` dinonaktifkan agar query `?token=…` tidak bocor; galat 500 hanya mencatat `request_id` dan `error_type`.
- **Dependensi:** `pip-audit` (`apps/api` & `packages/ai`), `pnpm audit --prod --audit-level=high` (padanan `npm audit --omit=dev` untuk `pnpm-lock.yaml`), `gitleaks` di CI (`.github/workflows/security.yml`, jalan tiap PR/push & mingguan), dan Dependabot (`.github/dependabot.yml`); kunci versi.
- **LLM:** redaksi PII sebelum kirim; pilih pengaturan penyedia yang tidak melatih dengan data pengguna; simpan ringkasan kebijakan penyedia di `docs/adr/`.
- **Anti-penyalahgunaan:** batas biaya harian; deteksi input bukan lowongan; batas panjang.
- **Cadangan:** harian; uji pemulihan.

## 4. Kepatuhan UU Pelindungan Data Pribadi (UU 27/2022) — panduan kerja
(Konfirmasi dengan dosen pendamping atau konsultan hukum sebelum rilis publik.)
- Dasar pemrosesan: persetujuan eksplisit, terpisah per tujuan (pengingat, simpan teks lowongan, simpan transkrip).
- Hak subjek: akses/ekspor (`GET /v1/me/export`), koreksi (ubah profil), penghapusan (`DELETE /v1/me`).
- Kebijakan privasi berbahasa Indonesia sederhana, mencantumkan penyedia pihak ketiga (Supabase, penyedia LLM, layanan email).
- Retensi tertulis (lihat `04`).
- Prosedur insiden: isolasi, nilai dampak, beri tahu pengguna terdampak, perbaiki, catat. Satu penanggung jawab.
- Lokasi data: pilih region terdekat (Singapura) dan cantumkan.

## 5. Model ancaman ringkas
| Ancaman | Kontrol |
|---|---|
| Akses data pengguna lain | RLS + tes dua JWT |
| SSRF lewat tautan | Daftar kontrol §3 |
| Prompt injection dari isi lowongan | Keluaran berskema + validasi; LLM tanpa alat; teks lowongan diperlakukan sebagai data; verifikasi kutipan |
| Biaya meledak | Batas laju, batas harian, cache |
| Kebocoran kunci | Secret manager, tidak di klien, rotasi |
| Penyalahgunaan Ruang Latihan | Batas sesi, filter keluaran, tanpa penyimpanan audio |

## 6. Daftar periksa keamanan sebelum rilis
RLS teruji · tidak ada rahasia di repo (jalankan pemindai rahasia) · header keamanan aktif · SSRF teruji · rate limit aktif · `llm_usage` dan batas harian aktif · kebijakan privasi terbit · ekspor dan hapus akun teruji · CORS benar · dependensi bersih dari kerentanan kritis.
