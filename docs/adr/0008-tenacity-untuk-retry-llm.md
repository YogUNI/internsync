# 0008 — tenacity untuk retry klien LLM

- Tanggal: 2026-12-17
- Status: diputuskan
- Konteks: `docs/10` 3.6 meminta retry untuk galat jaringan (bukan galat skema) pada
  klien LLM. `apps/api` sudah memakai `tenacity`, tetapi `packages/ai` belum.
- Opsi:
  - A. **tenacity** (sudah dipakai di API) dengan `AsyncRetrying`, hanya untuk
    `TransportError/Timeout` dan status 429/5xx; 4xx lain langsung gagal.
  - B. Loop retry manual — mudah, tetapi tersebar dan sulit diuji konsisten.
- Keputusan: **Opsi A**, `tenacity>=9.2.1` sebagai dependency `packages/ai`.
- Alasan: satu mekanisme retry di seluruh repo, kebijakan eksplisit (jumlah
  percobaan, backoff), dan tidak menarik SDK penyedia mana pun.
- Konsekuensi: `uv add tenacity` di `packages/ai`; klien tetap menyembunyikan
  `_RetryableError` dan mengubah kegagalan akhir menjadi `LLMUnavailable`, sesuai
  fallback Tier 1 di `docs/03`.
