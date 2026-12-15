# 0002 — Verifikasi JWT memakai PyJWT[crypto]

- Tanggal: 2026-12-15
- Status: diputuskan
- Konteks: `docs/10` 0.3 semula memasang `python-jose[cryptography]`. Rilis terakhir `python-jose` adalah
  3.5.0 (28 Mei 2025) dan repo-nya membuka issue #341 (CVE pustaka `ecdsa`, tidak direncanakan diperbaiki).
  Proyek Supabase baru (sejak 1 Okt 2025) menandatangani JWT dengan kunci asimetris (ES256/RSA) lewat JWKS,
  sedangkan stack Supabase lokal memakai secret HS256. Dokumentasi FastAPI saat ini memasang `PyJWT`
  (`uv add pyjwt`, plus `pyjwt[crypto]` untuk ECDSA).
- Opsi yang dipertimbangkan:
  - A. Tetap `python-jose[cryptography]` — sesuai dokumen lama, tetapi pustaka minim pemeliharaan.
  - B. `PyJWT[crypto]` — aktif dipelihara (2.15.1), dukungan ES256/RS256 lewat `cryptography`, mendukung
    verifikasi `PyJWKClient` untuk JWKS.
- Keputusan: **Opsi B**: `PyJWT[crypto]`; API mendukung dua jalur verifikasi — JWKS (hosted, ES256) dan
  secret HS256 (lokal/legacy).
- Alasan: keamanan dan dukungan algoritma yang dibutuhkan Supabase saat ini; menghindari dependensi tanpa
  perawatan.
- Konsekuensi: `SUPABASE_JWT_SECRET` ditambahkan ke `apps/api/.env.example`; dokumen `02` §4 dan `10` 0.3
  diperbarui; verifikasi token diimplementasikan di Fase 1/3 dengan tes untuk kedua jalur.
- Dokumen yang diperbarui: `docs/02-arsitektur.md`, `docs/10-rencana-eksekusi.md`, `CHANGELOG.md`.
