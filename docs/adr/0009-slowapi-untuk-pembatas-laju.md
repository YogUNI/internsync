# 0009 — slowapi untuk pembatas laju

- Tanggal: 2026-12-17
- Status: diputuskan
- Konteks: `docs/05` §1 menetapkan batas laju per IP untuk tamu (5/jam) dan per
  pengguna untuk pengguna masuk (30/jam). Aplikasi berjalan sebagai proses tunggal
  dengan beberapa worker Uvicorn (lihat `Dockerfile`), jadi penghitung di memori
  tidak cukup. `slowapi` sudah terpasang sebagai dependency tetapi belum dipakai.
- Opsi:
  - A. **slowapi** dengan `Limiter(key_func=..., storage_uri=...)`. Mendukung
    backend memori maupun Redis, dan punya dekorator/`Request` hook yang cocok
    dengan FastAPI.
  - B. Penghitung sendiri di tabel `llm_usage`/tabel baru. Lebih banyak kode dan
    migrasi, tetapi presisi antar-worker.
  - C. Tanpa pembatas laju; hanya batas anggaran harian LLM.
- Keputusan: **Opsi A** sekarang, dengan `RATE_LIMIT_STORAGE_URI` dari konfigurasi.
  Default memori (satu proses) untuk pengembangan; **produksi wajib mengisi
  Redis** agar penghitung dibagi antar-worker. Batas anggaran `llm_usage` tetap
  menjadi jaring terakhir.
- Alasan: memenuhi spesifikasi tanpa migrasi baru, dan jalur Redis sudah tersedia
  saat skala menuntut. Alternatif B menambah tabel khusus laju yang belum
  dibutuhkan pada tahap ini.
- Konsekuensi: `Limiter` dipasang sebagai middleware; melewati batas →
  `429 rate_limited` (problem+json). Bila `RATE_LIMIT_STORAGE_URI` kosong, ada
  catatan di `docs/11` bahwa batas hanya berlaku per-worker.
