---
name: eval-harness
description: Menjalankan dan membaca evaluasi AI pada golden set, termasuk ablasi dan laporan. Gunakan untuk Fase 7 dan sebelum mengklaim performa.
---
# Evaluasi
Sumber: `docs/09`. Golden set terkunci dan tidak pernah dipakai melatih; pembagian per organisasi. `make eval-smoke` di CI, `make eval-full` untuk laporan. Laporkan F1 per bidang, halusinasi, koreksi, biaya, latensi, kasus gagal. Ablasi: aturan, NER, LLM, cascade. Keputusan jalur dicatat sebagai ADR. Jangan menulis angka di dokumen tanpa laporan.
