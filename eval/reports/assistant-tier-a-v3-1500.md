# Laporan Evaluasi Otak Asisten INTERNSYNC — `tier-a-slang-rules`

- **Tanggal (UTC):** 2026-12-29T11:33:26+00:00
- **Dataset / Split:** `assistant_corpus.jsonl` (`test`, `n=205`)
- **Integritas split:** grouped-split anti-kebocoran (`0` overlap `template_group_id`, `0` overlap `author_id` pada `test`, `OOS >= 15%`).

## Ringkasan Metrik Utama

| Metrik | Nilai | Target / Catatan |
|---|---:|---|
| **Intent Macro-F1** | **0.9348** | 14 kelas (13 intent + `out_of_scope`) |
| **Intent Accuracy** | 0.9463 | Exact match intent |
| **Slot Exact-Match F1** | 0.9345 | P=0.9290, R=0.9401 |
| **OOS False-Trigger Rate** | **2.56%** | 2/78 (target ≤ 5%) |
| **ECE (10-bin)** | 0.0771 | Kalibrasi keyakinan |
| **Latency P50 / P95 CPU** | 0.31 / 31.57 ms | Target P95 ≤ 80 ms |

## Rincian Per Intent

| Intent | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| `update_profile` | 12 | 1.0000 | 1.0000 | 1.0000 |
| `add_experience` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `extract_posting` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `check_eligibility` | 9 | 0.8182 | 1.0000 | 0.9000 |
| `list_urgent` | 9 | 0.9000 | 1.0000 | 0.9474 |
| `move_application` | 9 | 1.0000 | 0.7778 | 0.8750 |
| `toggle_task` | 9 | 1.0000 | 0.8889 | 0.9412 |
| `check_plan` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `navigate` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `start_practice` | 9 | 1.0000 | 1.0000 | 1.0000 |
| `explain_feature` | 9 | 0.5625 | 1.0000 | 0.7200 |
| `undo_last_action` | 9 | 0.9000 | 1.0000 | 0.9474 |
| `career_consult` | 16 | 1.0000 | 0.6250 | 0.7692 |
| `out_of_scope` | 78 | 1.0000 | 0.9744 | 0.9870 |

## Kesalahan Teratas (Confusion Pairs)

- `career_consult` → `explain_feature`: 4
- `move_application` → `explain_feature`: 2
- `career_consult` → `check_eligibility`: 1
- `career_consult` → `list_urgent`: 1
- `toggle_task` → `explain_feature`: 1
- `out_of_scope` → `check_eligibility`: 1
- `out_of_scope` → `undo_last_action`: 1
