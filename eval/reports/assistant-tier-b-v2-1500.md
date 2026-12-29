# Laporan Evaluasi Otak Asisten INTERNSYNC — `tier-b-tfidf-calibrated-C4.0`

- **Tanggal (UTC):** 2026-12-29T11:46:12+00:00
- **Dataset / Split:** `assistant_corpus.jsonl` (`test`, `n=205`)
- **Integritas split:** grouped-split anti-kebocoran (`0` overlap `template_group_id`, `0` overlap `author_id` pada `test`, `OOS >= 15%`).

## Ringkasan Metrik Utama

| Metrik | Nilai | Target / Catatan |
|---|---:|---|
| **Intent Macro-F1** | **1.0000** | 14 kelas (13 intent + `out_of_scope`) |
| **Intent Accuracy** | 1.0000 | Exact match intent |
| **Slot Exact-Match F1** | 0.9677 | P=0.9483, R=0.9880 |
| **OOS False-Trigger Rate** | **0.00%** | 0/78 (target ≤ 5%) |
| **ECE (10-bin)** | 0.0394 | Kalibrasi keyakinan |
| **Latency P50 / P95 CPU** | 10.32 / 41.75 ms | Target P95 ≤ 80 ms |

## Rincian Per Intent

| Intent | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| `update_profile` | 12 | 1.0000 | 1.0000 | 1.0000 |
| `add_experience` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `extract_posting` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `check_eligibility` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `list_urgent` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `move_application` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `toggle_task` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `check_plan` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `navigate` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `start_practice` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `explain_feature` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `undo_last_action` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `career_consult` | 16 | 1.0000 | 1.0000 | 1.0000 |
| `out_of_scope` | 78 | 1.0000 | 1.0000 | 1.0000 |
