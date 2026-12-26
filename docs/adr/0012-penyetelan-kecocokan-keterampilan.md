# 0012 — Penyetelan kecocokan keterampilan & pilihan model embedding

- Tanggal: 2026-12-26
- Status: diputuskan (menjawab `docs/11` C7 dan C15)
- Konteks: `docs/10` 7.6 dan `docs/03` §5 meminta evaluasi 100 pasangan `(keterampilan profil, keterampilan syarat)` berlabel cocok/tidak untuk memilih model embedding lokal (`intfloat/multilingual-e5-small` vs `paraphrase-multilingual-MiniLM-L12-v2`) dan menyetel ambang kemiripan cosine sebelum memperbarui `schema/weights.yaml`. Sesuai Aturan Emas #3, keterampilan profil pengguna tidak pernah dikirim ke API AI pihak ketiga sehingga evaluasi dan potensi aktivasi embedding harus berjalan lokal.
- Eksperimen (`eval/golden/skill_pairs.jsonl`, 100 pasangan berlabel manual terkunci di `SKILL_PAIRS.sha256`: 25 `exact_alias`, 25 `semantic_close`, 30 `hard_negative`, 20 `unrelated`; arsip lengkap di `eval/reports/skill-matching-tuning.{json,md}`):
  - **Baseline `alias-only` (`USE_EMBEDDINGS=false`):** Precision **1,0000**, Recall 0,5800, F1 **0,7342**, Akurasi 79,0%, Recall Semantik 16,0%, Hard-Negative FP **0/30**.
  - **Kandidat A — `intfloat/multilingual-e5-small` (prefix resmi `query: `):** ruang cosine sangat anisotropik — pada ambang lama `0,82`, Precision jatuh ke **0,5402** dengan **29/30** Hard-Negative FP. Pada ambang terbaik `0,94`, F1 hanya **0,7500** (Recall Semantik 20,0%, Hard-Negative FP 0).
  - **Kandidat B — `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`:** ruang cosine terkalibrasi baik dengan tiga titik operasi jelas:
    - Ambang `0,56` (F1 maksimum): Precision 0,8936, Recall 0,8400, F1 **0,8660**, Recall Semantik 68,0%, Hard-Negative FP **5/30** (`SQL↔NoSQL`, `Photoshop↔Premiere Pro`, `Public Speaking↔Public Relations`, `Akuntansi Dasar↔Hukum Korporasi`, `Manajemen Acara↔Manajemen Keuangan`).
    - Ambang **`0,74` (presisi tinggi, dipilih):** Precision **0,9722**, Recall 0,7000, F1 **0,8140**, Akurasi 84,0%, Recall Semantik **40,0%**, Hard-Negative FP **1/30**.
    - Ambang `0,80` (nol false positive): Precision **1,0000**, Recall 0,6600, F1 0,7952, Recall Semantik 32,0%, Hard-Negative FP **0/30**.
- Keputusan:
  1. Memilih **`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`** dengan ambang cosine **`0.74`** di `schema/weights.yaml` (menggantikan default lama `multilingual-e5-small @ 0.82` yang terbukti terlalu permisif).
  2. Mempertahankan **`embedding.enabled: false`** secara bawaan pada rilis MVP (`C7`): alias + taksonomi deterministik menghasilkan presisi 100% dengan latensi 0 ms dan tanpa beban dependensi PyTorch/ONNX di kontainer API; `USE_EMBEDDINGS=1` dapat diaktifkan kemudian bersama runtime ONNX lokal tanpa mengubah `eligibility/engine.py`.
- Alasan: `MiniLM-L12-v2` mengalahkan `e5-small` secara telak (+0,0640 hingga +0,1160 F1 pada kurva ambang). Memilih ambang `0,74` ketimbang `0,56` memprioritaskan presisi (97,22%, hanya 1/30 false positive jebakan) agar skor kelayakan mahasiswa tidak menyesatkan, sekaligus menaikkan recall semantik dari 16% menjadi 40% bila embedding diaktifkan.
- Konsekuensi: `schema/weights.yaml` dan default `Weights` diperbarui ke `MiniLM-L12-v2` + `0.74`; nol dependensi produksi baru ditambahkan; `SKILL_PAIRS.sha256` diverifikasi pada setiap PR di CI `eval-smoke`.
