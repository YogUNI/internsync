# ml/ — Pipeline Pelatihan Lokal RTX 4060 & Riset AI INTERNSYNC

Direktori ini berisi skrip pelatihan ML/Deep Learning dan 3 notebook `.ipynb` siap jalan untuk dijalankan di **GPU lokal (NVIDIA RTX 4060 8 GB, Ada Lovelace)** maupun Google Colab/Kaggle:
1. **Tier 2 NER Lowongan (`docs/03` §3.3, Fase 7.5)** — Fine-tuning `indobenchmark/indobert-base-p1` (14 entitas BIO).
2. **Otak Asisten INTERNSYNC (`docs/16` §3.5, `MAT-17`, Batch F2)** — Ablasi jujur **Tier A** (Rule+Slang) vs **Tier B** (TF-IDF Word+Char + Calibrated Linear) vs **Tier C** (`indolem/indobertweet-base-uncased` + Temperature Scaling + ONNX INT8 CPU).
3. **Benchmark Poster CV/OCR (`eval/poster_eval.py`)** — Evaluasi multimodal & pembanding eksperimental OCR lokal GPU pada 30–50 poster magang nyata.

> **Aturan Emas #6:** Seluruh dependensi pelatihan (`torch`, `transformers`, `datasets`, `scikit-learn`, `seqeval`, `optimum`, `matplotlib`) terisolasi penuh di `.venv-train` dan **tidak pernah masuk ke image produksi** (`apps/api` atau `packages/ai`). Model hasil pelatihan hanya dipromosikan ke produksi jika mengungguli baseline pada *held-out / golden set* dengan latensi CPU terukur.

---

## 3 Rumus Ilmiah Anti-Overfitting (Wajib di Semua Notebook Lokal)
1. **Cell 1 — Hardware & Environment Diagnostics Otomatis (`ml/hardware_check.py`):** mencetak & menyimpan OS, CPU, RAM, GPU, CUDA, VRAM, `bf16`, dan sisa disk ke `model_card.json`.
2. **Disiplin Epoch & Anti-Overfitting:** `max_epochs = 25` + `EarlyStopping(patience=4)` + `load_best_model_at_end=True`, `bf16=True` (Ada Lovelace), `dataloader_num_workers=0` (aman di Windows), `label_smoothing=0.05`, `weight_decay=0.01`, cosine LR warmup, **3 seed (`42, 1337, 2026`)**, serta ekspor grafik **Train Loss vs Val Loss** (`loss_curves.png`).
3. **Strategi Hybrid Dataset:** data latih (`train`) dapat diperkaya kamus slang publik (*IndoCollex* CSV) atau lowongan publik Indonesia (Kaggle/Hugging Face bebas PII), sedangkan `val` & `test`/`golden` tetap 100% data mahasiswa Indonesia asli bebas kebocoran grup/penulis/organisasi.

---

## Setup Cepat di Laptop GPU RTX 4060 (Windows PowerShell)

Jalankan **sekali saja** dari root repositori `internsync/`:

```powershell
# 1. Buat venv pelatihan terisolasi (tidak menyentuh apps/api)
python -m venv ml\.venv-train
ml\.venv-train\Scripts\Activate.ps1

# 2. Pasang PyTorch CUDA 12.4 + dependensi pelatihan
pip install --upgrade pip
pip install torch --index-url https://download.pytorch.org/whl/cu124
pip install -r ml\requirements-train.txt

# 3. Daftarkan kernel Jupyter agar muncul di VS Code / Jupyter Lab
python -m ipykernel install --user --name internsync-train --display-name "Python 3 (.venv-train)"
```

Verifikasi GPU cepat sebelum membuka notebook:
```powershell
python ml\hardware_check.py
```

---

## Peta Berkas & 3 Notebook Siap Jalan

| Berkas | Fungsi |
|---|---|
| `hardware_check.py` | Diagnostik OS/CPU/RAM/GPU/CUDA/`bf16`/Disk (Cell 1 wajib di semua `.ipynb`). |
| `01_train_ner_indobert_rtx4060.ipynb` | **Notebook 1:** Fine-tune Tier 2 NER `indobenchmark/indobert-base-p1` (3 seed, `max_epochs=25`, `patience=4`, `bf16`, kurva loss, ekspor ONNX). |
| `02_train_assistant_nlp_rtx4060.ipynb` | **Notebook 2:** Pelatihan & ablasi 3 tingkat Otak Asisten INTERNSYNC (Tier A vs Tier B TF-IDF Calibrated vs Tier C `indolem/indobertweet-base-uncased`). |
| `03_eval_poster_cv_ocr.ipynb` | **Notebook 3:** Benchmark 30–50 poster magang nyata (`eval/poster_eval.py`) + sel pembanding eksperimental OCR lokal GPU. |
| `prepare_data.py` / `train_ner.py` / `export_onnx.py` | Skrip CLI Tier 2 NER (split per organisasi anti-overlap Golden Set, `seqeval`, kurva loss, ONNX). |
| `assistant/prepare_assistant_data.py` | Validator anti-kebocoran `template_group_id`/`author_id`, augmentasi slang/typo **khusus `train`**, dan dukungan CSV IndoCollex. |
| `assistant/train_intent_baseline.py` | Tier B Classical ML (`TF-IDF Word(1,2) + Char-WB(3,5)` + `GroupKFold(5)` + `CalibratedClassifierCV` + sweep ambang `τ` di `val`). |
| `assistant/train_indobert_joint.py` | Tier C Deep Learning (`indolem/indobertweet-base-uncased`, 3 seed, Temperature Scaling, kurva loss, ONNX INT8 CPU, `model_card.json`). |
| `tests/test_prepare_data.py` & `tests/test_assistant_ml.py` | Tes unit deterministik anti-kebocoran, CLI, diagnostik perangkat keras, & validasi sintaks + 3 aturan wajib di ketiga notebook `.ipynb`. |

---

## Alur Singkat via CLI

### A. Otak Asisten INTERNSYNC (Batch F2)
```powershell
# 1. Siapkan split anti-kebocoran + augmentasi khusus train
python ml\assistant\prepare_assistant_data.py --corpus eval\golden\assistant_corpus.jsonl --out-dir ml\artifacts\assistant_data --augment-multiplier 2

# 2. Latih & kalibrasi Tier B (TF-IDF Word+Char + Calibrated Linear)
python ml\assistant\train_intent_baseline.py --data-dir ml\artifacts\assistant_data --out-dir ml\artifacts\assistant_tier_b --report-out eval\reports\assistant-tier-b-calibrated

# 3. Latih Tier C (IndoBERTweet 3 seed + EarlyStopping + ONNX INT8 CPU)
python ml\assistant\train_indobert_joint.py --data-dir ml\artifacts\assistant_data --out-dir ml\artifacts\assistant_tier_c --report-out eval\reports\assistant-tier-c-indobertweet
```

### B. Tier 2 NER Lowongan (Fase 7.5)
```powershell
python ml\prepare_data.py --input ml\data_raw\train_postings_hybrid.jsonl --golden eval\golden\golden.jsonl --out-dir ml\artifacts\ner_bio_data --seed 42
python ml\train_ner.py --data-dir ml\artifacts\ner_bio_data --out-dir ml\artifacts\ner_indobert --seeds 42 1337 2026 --epochs 25 --patience 4
python ml\export_onnx.py --checkpoint ml\artifacts\ner_indobert\best --out-dir ml\artifacts\ner_indobert\onnx_int8 --model-id indobert-ner-rtx4060-v1
```

### C. Menjalankan Tes Unit `ml/`
```powershell
cd eval
uv run ruff check ../ml
uv run pytest ../ml/tests -v
```
