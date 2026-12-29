# Laporan Evaluasi Otak Asisten INTERNSYNC — `tier-c-indobertweet-base-uncased`

- **Tanggal (UTC):** 2026-12-29T12:06:57+00:00
- **Dataset / Split:** `assistant_corpus.jsonl` (`test`, `n=205`)
- **Integritas split:** grouped-split anti-kebocoran (`0` overlap `template_group_id`, `0` overlap `author_id` pada `test`, `OOS >= 15%`).

## Ringkasan Metrik Utama

| Metrik | Nilai | Target / Catatan |
|---|---:|---|
| **Intent Macro-F1** | **0.9800** | 14 kelas (13 intent + `out_of_scope`) |
| **Intent Accuracy** | 0.9805 | Exact match intent |
| **Slot Exact-Match F1** | 0.9588 | P=0.9422, R=0.9760 |
| **OOS False-Trigger Rate** | **0.00%** | 0/78 (target ≤ 5%) |
| **ECE (10-bin)** | 0.0158 | Kalibrasi keyakinan |
| **Latency P50 / P95 CPU** | 333.35 / 748.35 ms | Target P95 ≤ 80 ms |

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
| `navigate` | 9 | 1.0000 | 0.8889 | 0.9412 |
| `start_practice` | 9 | 0.9000 | 1.0000 | 0.9474 |
| `explain_feature` | 9 | 1.0000 | 0.8889 | 0.9412 |
| `undo_last_action` | 9 | 1.0000 | 0.8889 | 0.9412 |
| `career_consult` | 16 | 1.0000 | 0.9375 | 0.9677 |
| `out_of_scope` | 78 | 0.9630 | 1.0000 | 0.9811 |

## Kesalahan Teratas (Confusion Pairs)

- `career_consult` → `out_of_scope`: 1
- `navigate` → `start_practice`: 1
- `explain_feature` → `out_of_scope`: 1
- `undo_last_action` → `out_of_scope`: 1
