---
name: extraction-pipeline
description: Membangun atau mengubah pipeline ekstraksi lowongan (Tier 1 aturan, Tier 2 NER, Tier 3 LLM, verifikasi kutipan). Gunakan untuk tugas di Fase 3 dan 7.
---
# Pipeline ekstraksi
Sumber: `docs/03-engine-ai.md` §3, `schema/extraction.schema.json`, `prompts/extract_lowongan.md`.
Langkah: tulis tes normalizer lebih dulu → Tier 1 dengan offset kutipan → LLMClient (fake untuk tes) → Tier 3 hanya untuk bidang kosong → `verify_evidence` (persis atau fuzzy ≥ 90) → merge (Tier 1 menang untuk numerik) → normalisasi.
Jangan: menebak nilai, mengirim profil ke LLM, mengunci nama model di kode. Selalu catat `pipeline_version` dan `llm_usage`.
