---
name: eligibility-engine
description: Menulis atau mengubah mesin kelayakan deterministik (syarat mutlak, skor keterampilan, status keseluruhan). Gunakan untuk Fase 4.
---
# Mesin kelayakan
Sumber: `docs/03` §4–5. Fungsi murni tanpa I/O dan tanpa LLM. Status kriteria: pass/fail/unknown/not_applicable; data kosong = unknown. Overall: ada fail → belum_layak; ada unknown → perlu_verifikasi; selain itu layak. Skor keterampilan: exact/alias 1.0, semantik 0.5, selain itu 0; tampil dengan rincian.
Wajib: tes kasus tepi (semester akhir, IPK tanpa skala, jurusan campuran, dokumen opsional, profil kosong), tes determinisme, dan tes bahwa modul tidak mengimpor LLM.
