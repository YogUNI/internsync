---
name: practice-room
description: Membangun Ruang Latihan (suara, dialog LLM, rangkuman, karakter 2D/3D VRM). Gunakan untuk Fase 8; kerjakan bertahap dan hanya setelah inti stabil.
---
# Ruang Latihan
Sumber: `docs/07`, `prompts/interviewer.md`, `prompts/rubric.md`. Tahap 1 suara + karakter sederhana, tahap 2 VRM (three-vrm) dengan gerak bibir dari AnalyserNode, tahap 3 reaksi adaptif. Mesin status: idle→asking→waiting_for_user→listening→thinking. Penilaian hanya penyampaian dan struktur jawaban; tidak menilai kepribadian. Audio tidak disimpan. Sediakan mode ketik dan fallback 2D.
