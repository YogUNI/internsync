# Ablasi Tier 2 NER IndoBERT — GPU Lokal NVIDIA RTX 4060 8 GB (Golden Set `n=20`)

- **Model dasar:** `indobenchmark/indobert-base-p1` (14 entitas BIO, 29 label)
- **Perangkat latih:** NVIDIA GeForce RTX 4060 Laptop GPU (`8,0 GB VRAM`, CUDA `12.4`, `bf16=True`, PyTorch `2.6.0+cu124`)
- **Format produksi:** ONNX INT8 dinamis (`124,63 MB`, `opset=17`, `onnxruntime` CPU 4 thread)
- **Korpus latih hybrid (`docs/16` §3.6):** `74.569` lowongan dipindai (`alflax77/glints-job-scraping` MIT + `Alifahza30/se-competency-indonesia-` 4 portal Indonesia) → **`2.200` lowongan unik** (`1.803` organisasi, maks 3/organisasi, `2.011` sinyal magang/mahasiswa, **`0` irisan organisasi** dengan `eval/golden/golden.jsonl`), split BIO terstratifikasi: `train=1.529 | val=336 | test=335`.

## Perbandingan Ablasi pada Golden Set (`eval/golden/golden.jsonl`, `n=20`, Biaya `$0,00`)

| Konfigurasi | Core F1 (5 bidang) | Overall F1 (17 bidang) | Exact Match | Halusinasi | False Fill | `company` F1 (P / FP) | `location` F1 (P / FP) | `position` F1 (P / FP) | `benefits` F1 | Latensi CPU P50 / P95 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Baseline `rules` (`0.3.0-rules`)** | 0.8773 | 0.7283 | 65.29% | 0.00% | 0.00% | 0.6667 (`1.00` / 0) | 0.5217 (`0.86` / 1) | 0.4444 (`0.86` / 1) | 0.0000 | 8.31 / 32.00 ms |
| **`rules + ner` v1 (`ner-indobert-v1`)** | 0.8773 | **0.7653** (+3,70%) | 67.35% | 0.00% | 0.00% | 0.7368 (`0.78` / 4) | 0.6429 (`0.75` / 3) | 0.5263 (`0.56` / 8) | **0.3704** | 52.17 / 220.98 ms |
| **`rules + ner` v2 (`ner-indobert-v2`, Produksi)** | 0.8773 | **0.7540** (+2,57%) | 67.35% | 0.00% | 0.00% | **0.8235 (`1.00` / 0)** | **0.7407 (`0.91` / 1)** | 0.5143 (`0.60` / 6) | 0.0000 | **46.73 / 89.52 ms** |

## Audit Anti-Overfitting v1 vs v2 (3 Random Seed: `42, 1337, 2026`)

| Dimensi | v1 (`ner_indobert`) | v2 (`ner_indobert_v2`, Dipilih ke Produksi) |
|---|---|---|
| Kriteria `EarlyStopping` | `metric_for_best_model="f1"`, `patience=4` | `metric_for_best_model="eval_loss"`, `patience=3` |
| Regularisasi | `lr=3e-5`, `weight_decay=0.01`, `label_smoothing=0.0` | `lr=2.5e-5`, `weight_decay=0.03`, `label_smoothing=0.05` |
| Epoch berhenti (3 seed) | `18 / 25 / 22` | **`8 / 7 / 7`** (berhenti tepat di titik lembah *Val Loss*) |
| Perilaku *Validation Loss* | Naik drastis (`1,07 → 1,93`, *late overconfidence*) | Stabil (`1,289–1,366`, bebas *runaway overfitting*) |
| Model Card arsip | `eval/reports/ner-indobert-v1-model-card.json` | `eval/reports/ner-indobert-v2-model-card.json` |
| Laporan lengkap Golden Set | `eval/reports/ner-indobert-v1.{md,json}` | `eval/reports/ner-indobert-v2.{md,json}` |

## Keputusan Aktivasi Produksi (`NER_MODEL_PATH`)

Model **`ml/artifacts/ner_indobert_v2/onnx_int8`** dipilih sebagai model Tier 2 NER aktif karena:
1. **Kalibrasi & presisi jauh lebih bersih di bidang utama:** `company` naik `+15,68%` F1 dengan **presisi `1,0000` (0 *false positive*)** dan `location` naik `+21,90%` F1 dengan **presisi `0,9091` (1 FP)** dibandingkan v1 yang overfit (4 FP `company`, 3 FP `location`, 8 FP `position`).
2. **Nol halusinasi & nol *false fill*:** seluruh 221 prediksi terverifikasi kutipan sumbernya (`0,00%` halusinasi, `0,00%` mengisi `tidak_disebutkan`) dengan biaya `$0,00` dan latensi CPU ONNX INT8 `P50=46,73 ms / P95=89,52 ms` (uji sampel tunggal `19,4 ms`).
3. **Pelengkap ideal cascade Tier 1 → Tier 2 → Tier 3:** bidang `benefits` yang bersifat naratif tetap dibaca presisi oleh Tier 3 Gemini Flash-Lite pada cascade penuh, sementara Tier 2 NER v2 langsung menutup celah `company`, `location`, dan `position` secara lokal tanpa biaya LLM saat offline atau sebelum eskalasi.
