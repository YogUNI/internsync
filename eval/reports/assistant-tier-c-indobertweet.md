# Laporan Evaluasi Otak Asisten INTERNSYNC — `tier-c-indobertweet-base-uncased`

- **Tanggal (UTC):** 2026-12-28T13:56:47+00:00
- **Dataset / Split:** `assistant_corpus.jsonl` (`test`, `n=45`)
- **Integritas split:** grouped-split anti-kebocoran (`0` overlap `template_group_id`, `0` overlap `author_id` pada `test`, `OOS >= 15%`).

## Ringkasan Metrik Utama

| Metrik | Nilai | Target / Catatan |
|---|---:|---|
| **Intent Macro-F1** | **1.0000** | 13 kelas (12 intent + `out_of_scope`) |
| **Intent Accuracy** | 1.0000 | Exact match intent |
| **Slot Exact-Match F1** | 0.7850 | P=0.7368, R=0.8400 |
| **OOS False-Trigger Rate** | **0.00%** | 0/9 (target ≤ 5%) |
| **ECE (10-bin)** | 0.0001 | Kalibrasi keyakinan |
| **Latency P50 / P95 CPU** | 38.97 / 83.29 ms | Target P95 ≤ 80 ms |

## Rincian Per Intent

| Intent | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| `update_profile` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `add_experience` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `extract_posting` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `check_eligibility` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `list_urgent` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `move_application` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `toggle_task` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `check_plan` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `navigate` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `start_practice` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `explain_feature` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `undo_last_action` | 3 | 1.0000 | 1.0000 | 1.0000 |
| `out_of_scope` | 9 | 1.0000 | 1.0000 | 1.0000 |
