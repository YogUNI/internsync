# Laporan Evaluasi RAG Lokal BM25 — Asisten INTERNSYNC v2

- **Tanggal (UTC):** 2026-12-29T05:08:51+00:00
- **Dataset query:** `rag_queries.jsonl` (`n=30`)
- **Ukuran Knowledge Base:** `65` chunks (target ≥ 60)

## Ringkasan Metrik Retrieval

| Metrik | Nilai | Target |
|---|---:|---|
| **Recall@1** | 1.0000 | Top-1 exact section |
| **Recall@3** | **1.0000** | **≥ 0.90** |
| **Doc Recall@3** | 1.0000 | Dokumen tepat di Top-3 |
| **MRR@3** | **1.0000** | **≥ 0.85** |
| **Latency P50 / P95 CPU** | 0.39 / 0.56 ms | Pencarian lokal tanpa jaringan |

Semua query uji masuk dalam Top-3 chunk target.
