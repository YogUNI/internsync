# 0006 — jsdom sebagai dev-dependency untuk tes komponen

- Tanggal: 2026-12-16
- Status: diputuskan
- Konteks: `docs/10` 2.3 mewajibkan tes komponen untuk komponen domain (empat keadaan per komponen).
  Vitest sudah terpasang dan berjalan dengan `environment: "node"`; `@testing-library/react` dan
  `@testing-library/jest-dom` sudah ada, tetapi lingkungan DOM untuk merender komponen belum ada.
- Opsi yang dipertimbangkan:
  - A. **jsdom** sebagai dev-dependency, tes komponen memakai docblock `@vitest-environment jsdom`.
  - B. `happy-dom` — lebih cepat, tetapi dukungan API Radix (pointer capture, `matchMedia`) lebih rentan.
  - C. Hanya tes E2E Playwright — lambat, tidak bisa memeriksa keadaan komponen satu per satu, dan
    menjadikan umpan balik pengembangan mahal.
- Keputusan: **Opsi A**, `jsdom@^26.1.0` (bukan 31.x karena Node lokal 22.14 < syarat 22.22.2 dari jsdom 31).
  Tidak ada `setupFiles` global; setiap berkas tes komponen mengimpor `@testing-library/jest-dom/vitest`
  sendiri dan memakai docblock lingkungan, sehingga tes logika murni tetap berjalan di Node.
- Alasan: jsdom adalah standar de-facto untuk RTL, tidak masuk bundel produksi (devDependency), dan
  pinning ke 26 menjaga kompatibilitas Node 22.14 yang dipakai di mesin pengembang.
- Konsekuensi: satu paket dev baru (beserta transitifnya) di `apps/web`; tes komponen wajib menyertakan
  docblock `@vitest-environment jsdom`; komponen yang memakai `window.matchMedia` perlu stub manual
  bila dipakai di tes.
