# Ablasi 3 Tingkat - Otak Asisten INTERNSYNC (Held-Out Test n=45)

| Tier / Model | Intent Macro-F1 | Slot F1 | OOS-FTR (<= 5%) | ECE | Latency P95 CPU |
|---|---:|---:|---:|---:|---:|
| **Tier A** (`slang_normalizer` + Rules) | 1.0000 | 0.7850 | 0.00% | 0.0544 | 36.07 ms |
| **Tier B** (TF-IDF Word+Char + Calibrated Linear) | 1.0000 | 0.7850 | 0.00% | 0.1096 | 44.27 ms |
| **Tier C** (`indolem/indobertweet-base-uncased`) | 1.0000 | 0.7850 | 0.00% | 0.0001 | 83.29 ms |
