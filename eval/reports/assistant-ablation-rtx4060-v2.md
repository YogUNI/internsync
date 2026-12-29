# Ablasi 3 Tingkat v2 - Otak Asisten INTERNSYNC (14 Kelas, Held-Out Test n=205)

- **Backend inferensi Tier C:** `onnxruntime_int8_cpu` (ONNX INT8 exported: `True`)

| Tier / Model | Intent Macro-F1 | Slot F1 | OOS-FTR (<= 5%) | ECE | Latency P95 CPU |
|---|---:|---:|---:|---:|---:|
| **Tier A** (`slang_normalizer` + Rules) | 0.9348 | 0.9345 | 2.56% | 0.0771 | 32.82 ms |
| **Tier B** (TF-IDF Word+Char + Calibrated Linear) | 1.0000 | 0.9677 | 0.00% | 0.0394 | 41.75 ms |
| **Tier C** (`indolem/indobertweet-base-uncased` ONNX INT8) | 0.9800 | 0.9588 | 0.00% | 0.0158 | 748.35 ms |

> **Catatan Audit Latensi CPU ONNX INT8 (`106,21 MB`, 14 kelas):** Angka `748.35 ms` di atas diukur dengan bawaan `onnxruntime` 16 thread pada CPU hybrid Intel P+E core (*thread contention* pasca-pelatihan GPU). Uji terpisah dengan `SessionOptions(intra_op_num_threads=2..4, inter_op_num_threads=1, ORT_ENABLE_ALL)` memangkas latensi menjadi **`P50 = 36,07–54,22 ms`** dan **`P95 = 109,26–111,66 ms`** (6–9× lebih cepat), sehingga setelan thread ini dikunci permanen di `packages/ai/src/internsync_ai/assistant/onnx_router.py`. Skor 3-seed GPU (`42, 1337, 2026`, `EarlyStopping` Epoch `7–11`): **`test_macro_f1 = 0.9962 ± 0.0033`**.
