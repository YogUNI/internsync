# ml/ — Pipeline Pelatihan Tier 2 NER (Jalur B, Fase 7.5)

Direktori ini berisi skrip riset dan pelatihan Deep Learning NER (**IndoBERT** / **XLM-RoBERTa** / **mDeBERTa**) untuk ekstraksi syarat lowongan magang Indonesia (`docs/03-engine-ai.md` §3.3).

> **Aturan Emas:** Dependensi pelatihan (`torch`, `transformers`, `datasets`, `seqeval`) **tidak pernah masuk ke image produksi** (`apps/api` atau `packages/ai`). Model hasil fine-tune hanya diaktifkan di produksi (`NER_MODEL_PATH`) **jika menang atau lebih hemat tanpa menurunkan F1** pada Golden Set dibanding Jalur A (`ADR` wajib).

## Struktur Berkas
- `requirements-train.txt` — daftar paket pelatihan untuk Google Colab / Kaggle GPU.
- `prepare_data.py` — mengonversi data latih JSONL (500–1.000+ lowongan berlabel span/nilai) ke format token + BIO 14 entitas (`docs/03` §3.3), memisahkan `train / val / test` **per organisasi** (anti kebocoran data), dan menolak bila ada organisasi yang tumpang tindih dengan `eval/golden/golden.jsonl`.
- `train_ner.py` — fine-tuning `AutoModelForTokenClassification` dengan jendela geser (`max_length=512`, `stride=128`), metrik `seqeval` (precision, recall, F1 per entitas), multi-seed (`--seeds 42 43 44`), early stopping, dan penyimpanan checkpoint terbaik.
- `export_onnx.py` — mengekspor model terbaik ke direktori ONNX CPU (`model.onnx`, `tokenizer.json`, `labels.json`, `metadata.json`) + uji latensi CPU.
- `train_ner_colab.ipynb` — notebook siap pakai untuk dijalankan di **Google Colab GPU (T4 gratis)**.
- `tests/test_prepare_data.py` — tes unit deterministik untuk penyelarasan BIO, split per organisasi, dan anti-overlap Golden Set.

## Alur Singkat (Colab / Lokal GPU)
1. **Siapkan dataset BIO (split per organisasi + cek disjoint Golden Set):**
   ```bash
   python ml/prepare_data.py \
     --input data/train_postings.jsonl \
     --golden eval/golden/golden.jsonl \
     --out-dir ml/data_bio \
     --seed 42
   ```
2. **Latih model (3 seed + early stopping):**
   ```bash
   python ml/train_ner.py \
     --data-dir ml/data_bio \
     --model-name indobenchmark/indobert-base-p1 \
     --out-dir ml/artifacts/indobert-ner \
     --seeds 42 43 44 \
     --epochs 8
   ```
3. **Ekspor ke ONNX CPU:**
   ```bash
   python ml/export_onnx.py \
     --checkpoint ml/artifacts/indobert-ner/best \
     --out-dir ml/artifacts/onnx \
     --model-id indobert-ner-v1
   ```
4. **Evaluasi & Ablasi pada Golden Set (`eval/harness.py`):**
   ```bash
   cd eval
   # Tier 2 NER saja
   uv run python harness.py --set golden --tiers ner --ner-model ../ml/artifacts/onnx --pipeline-version 0.2.0-ner-only
   # Cascade penuh (Tier 1 + Tier 2 NER + Tier 3 LLM)
   uv run python harness.py --set golden --tiers rules,ner,llm --ner-model ../ml/artifacts/onnx --model gemini-3.5-flash-lite --pipeline-version 0.2.0-full-cascade
   # Bandingkan melawan Jalur A
   uv run python harness.py --compare reports/0.2.0-rules-smoke.json reports/0.2.0-cascade-gemini-3.5-flash-lite.json reports/0.2.0-full-cascade.json --compare-out reports/jalur-a-vs-b.md
   ```
