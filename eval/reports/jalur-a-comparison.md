# Perbandingan Evaluasi & Ablasi (`docs/09` §5)

| Versi / Kandidat | Tiers | n | F1 Inti (5) | F1 Semua (17) | Exact | Halusinasi | False Fill | Galat LLM | p50 (ms) | p95 (ms) | Biaya/eks (USD) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.1.0-rules-smoke` | `rules` | 20 | **0.5903** | 0.4875 | 44.7% | 0.00% | 0.00% | 0 | 10.2 | 76.1 | $0.000000 |
| `0.1.0-cascade-gemini-3.5-flash-lite` | `rules,llm` | 20 | **0.9105** | 0.6874 | 66.2% | 0.00% | 0.00% | 0 | 3229.5 | 4827.5 | $0.003365 |
| `0.1.0-cascade-gemini-3.1-flash-lite` | `rules,llm` | 20 | **0.8935** | 0.6766 | 64.4% | 0.00% | 0.00% | 1 | 1609.0 | 5711.0 | $0.001330 |
| `0.1.0-cascade-gemini-3-flash-preview` | `rules,llm` | 20 | **0.7152** | 0.5612 | 50.6% | 0.00% | 0.00% | 15 | 13842.1 | 60276.5 | $0.000895 |
| `0.1.0-llm-gemini-3.5-flash-lite` | `llm` | 20 | **0.8605** | 0.8662 | 79.7% | 0.00% | 2.38% | 2 | 2606.1 | 2975.3 | $0.003857 |

## F1 Bidang Inti per Kandidat (`docs/09` §4)
| Bidang Inti | `0.1.0-rules-smoke` | `0.1.0-cascade-gemini-3.5-flash-lite` | `0.1.0-cascade-gemini-3.1-flash-lite` | `0.1.0-cascade-gemini-3-flash-preview` | `0.1.0-llm-gemini-3.5-flash-lite` |
|---|---:|---:|---:|---:|---:|
| `min_semester` | 0.8125 | 0.9143 | 0.8824 | 0.8485 | 0.8824 |
| `accepted_majors` | 0.2963 | 0.9176 | 0.8916 | 0.5397 | 0.9425 |
| `min_gpa` | 0.7368 | 1.0000 | 1.0000 | 0.8571 | 0.9565 |
| `deadline` | 0.3478 | 1.0000 | 0.9730 | 0.5926 | 0.9444 |
| `required_documents` | 0.7579 | 0.7207 | 0.7207 | 0.7379 | 0.5769 |
