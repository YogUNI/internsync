# Laporan Evaluasi — `ner-indobert-v1`

- **Dataset:** `golden` (20 lowongan)
- **Tier aktif:** `rules, ner`
- **Seed:** `42`
- **Waktu:** `2026-12-30T08:20:29+00:00`

## Ringkasan Metrik
| Metrik | Nilai | Catatan / Target (`docs/09` §4) |
|---|---|---|
| F1 bidang inti (macro, 5 bidang) | **0.8773** | Target akhir ≥ 0,85 (cascade penuh) |
| F1 semua bidang (macro, 17 bidang) | **0.7653** | Dilaporkan |
| Kecocokan persis (17 bidang) | **67.35%** | Dilaporkan |
| Halusinasi (kutipan tak valid) | **0.00%** (0/240) | Target < 5% |
| False fill (mengisi `tidak_disebutkan`) | **0.00%** (0/42) | Makin kecil makin baik |
| Koreksi pengguna | **tidak tersedia (belum ada log koreksi uji)** | Dilaporkan |
| Latensi p50 / p95 | **52.17 ms / 220.98 ms** | Target p50 ≤ 6.000 ms, p95 ≤ 10.000 ms |
| Biaya total / rata-rata | **$0.000000 / $0.000000** | USD per ekstraksi |
| Galat LLM (fallback) | **0/20** | Makin kecil makin baik |

## Metrik per Bidang (17 bidang)
| Bidang | Inti | TP | FP | FN | Precision | Recall | F1 | Exact | Halusinasi | False Fill |
|---|---|---|---|---|---|---|---|---|---|---|
| `position` | — | 10 | 8 | 10 | 0.5556 | 0.5000 | **0.5263** | 35.0% | 0 | 0 |
| `company` | — | 14 | 4 | 6 | 0.7778 | 0.7000 | **0.7368** | 70.0% | 0 | 0 |
| `field_area` | — | 2 | 2 | 18 | 0.5000 | 0.1000 | **0.1667** | 0.0% | 0 | 0 |
| `location` | — | 9 | 3 | 7 | 0.7500 | 0.5625 | **0.6429** | 65.0% | 0 | 0 |
| `work_mode` | — | 19 | 1 | 0 | 0.9500 | 1.0000 | **0.9744** | 95.0% | 0 | 0 |
| `duration_months` | — | 18 | 1 | 1 | 0.9474 | 0.9474 | **0.9474** | 95.0% | 0 | 0 |
| `start_date` | — | 14 | 0 | 0 | 1.0000 | 1.0000 | **1.0000** | 100.0% | 0 | 0 |
| `deadline` | Ya | 17 | 0 | 2 | 1.0000 | 0.8947 | **0.9444** | 85.0% | 0 | 0 |
| `min_semester` | Ya | 17 | 0 | 2 | 1.0000 | 0.8947 | **0.9444** | 90.0% | 0 | 0 |
| `accepted_majors` | Ya | 32 | 1 | 13 | 0.9697 | 0.7111 | **0.8205** | 65.0% | 0 | 0 |
| `min_gpa` | Ya | 9 | 0 | 3 | 1.0000 | 0.7500 | **0.8571** | 85.0% | 0 | 0 |
| `required_documents` | Ya | 41 | 5 | 13 | 0.8913 | 0.7593 | **0.8200** | 55.0% | 0 | 0 |
| `required_skills` | — | 32 | 5 | 24 | 0.8649 | 0.5714 | **0.6882** | 35.0% | 0 | 0 |
| `preferred_skills` | — | 11 | 1 | 12 | 0.9167 | 0.4783 | **0.6286** | 40.0% | 0 | 0 |
| `program_type` | — | 8 | 0 | 1 | 1.0000 | 0.8889 | **0.9412** | 95.0% | 0 | 0 |
| `benefits` | — | 10 | 7 | 27 | 0.5882 | 0.2703 | **0.3704** | 35.0% | 0 | 0 |
| `contact` | — | 20 | 0 | 0 | 1.0000 | 1.0000 | **1.0000** | 100.0% | 0 | 0 |

## Kasus Gagal Terkelompok (`docs/09` §5)

### Menurut Format
- **`daftar`** (4 lowongan): g-005, g-009, g-011, g-015
- **`paragraf`** (4 lowongan): g-002, g-006, g-010, g-014
- **`poster`** (3 lowongan): g-012, g-016, g-020
- **`tabel`** (4 lowongan): g-004, g-008, g-013, g-017

### Menurut Bahasa
- **`en`** (4 lowongan): g-005, g-008, g-012, g-015
- **`id`** (7 lowongan): g-002, g-004, g-009, g-010, g-013, g-014, g-020
- **`mixed`** (4 lowongan): g-006, g-011, g-016, g-017
