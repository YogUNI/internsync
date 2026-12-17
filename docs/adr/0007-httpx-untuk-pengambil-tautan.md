# 0007 — httpx untuk pengambil tautan aman

- Tanggal: 2026-12-17
- Status: diputuskan
- Konteks: `docs/03` §3.1 mewajibkan pengambilan tautan dengan kontrol redirect,
  batas ukuran/waktu, dan validasi alamat per hop (anti-SSRF). `packages/ai`
  belum punya klien HTTP; `apps/api` sudah memakai httpx, tetapi paket AI harus
  bisa diuji dan dipakai tanpa FastAPI.
- Opsi yang dipertimbangkan:
  - A. **httpx** dengan `follow_redirects=False` dan streaming — redirect ditangani
    manual sehingga setiap hop bisa divalidasi; transport bisa di-mock di tes.
  - B. `urllib.request` — mengikuti redirect secara otomatis dan sulit dibatasi per
    hop tanpa handler khusus; streaming ukuran lebih rumit.
  - C. `requests` — membawa dependensi baru lagi dan tidak dipakai di tempat lain.
- Keputusan: **Opsi A**, `httpx` sebagai dependency `packages/ai`, dengan
  `httpx.MockTransport` untuk tes tanpa jaringan.
- Alasan: satu pustaka HTTP di seluruh repo (API sudah memakainya), API sinkron
  sederhana, dukungan streaming untuk batas 2 MB, dan mock transport membuat tes
  SSRF/redirect deterministik.
- Konsekuensi: `uv add httpx` di `packages/ai`; validasi DNS tetap memiliki celah
  TOCTOU (cek resolusi lalu koneksi), sehingga DNS produksi harus terkendali dan
  IP literal/privat ditolak lebih dulu.
