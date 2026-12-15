---
description: Gaya kode Python dan TypeScript
---
- Python 3.12, ruff (line 100), mypy strict, Pydantic v2, async untuk I/O, fungsi murni untuk logika inti (tanpa I/O). Tes dulu untuk normalizer, Tier 1, kelayakan, pembangkit tugas.
- TypeScript strict, tanpa `any`; validasi masukan dengan Zod; data server via TanStack Query; tipe API dari OpenAPI hasil generate.
- Komentar teknis boleh berbahasa Inggris; teks pengguna berbahasa Indonesia dan berada di berkas salinan (`lib/copy/*`), bukan tersebar.
- Log terstruktur tanpa data pribadi; sertakan `request_id`.
- Commit: Conventional Commits. Satu PR kecil per langkah rencana.
