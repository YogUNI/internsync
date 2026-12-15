# 0003 — Layout `packages/ai` (uv `src/`) dan `jsonschema` untuk tes kontrak

- Tanggal: 2026-12-15
- Status: diputuskan
- Konteks: `docs/02` §5 semula menaruh paket di `packages/ai/internsync_ai/`. `uv init --package`
  (0.12.16) menghasilkan layout `src/internsync_ai/` dengan backend `uv_build`; `apps/api` memakai
  `app/` (bukan paket `src/`) agar `uvicorn app.main:app` tetap sederhana. Tes model harus membuktikan
  keluaran `model_dump()` lolos `schema/extraction.schema.json`.
- Opsi yang dipertimbangkan:
  - A. Memaksakan layout root (`internsync_ai/`) dengan `hatchling` — lebih banyak konfigurasi manual.
  - B. Menerima layout `src/` bawaan `uv` dan memperbarui dokumen.
- Keputusan: **Opsi B**; tambahkan `jsonschema` sebagai dependensi dev `packages/ai` untuk tes kontrak.
- Alasan: sedikit konfigurasi, sesuai alat yang dipakai; tes kontrak memakai validator JSON Schema resmi.
- Konsekuensi: `docs/02` §5 dan `docs/10` 0.4 diperbarui; `Field[T]` memakai sintaks generik PEP 695
  (`class Field[T]`) agar lolos ruff UP046; `apps/api` bergantung editable ke `packages/ai`.
- Dokumen yang diperbarui: `docs/02-arsitektur.md`, `docs/10-rencana-eksekusi.md`, `CHANGELOG.md`.
