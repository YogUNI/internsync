# 0011 — Pemilihan model LLM Jalur A (`gemini-3.5-flash-lite`)

- Tanggal: 2026-12-26
- Status: diputuskan (baseline awal pada seed v0 20 lowongan; diverifikasi ulang setelah Fase 7.3)
- Konteks: `docs/10` 7.4 dan `docs/03` §3.4 mensyaratkan pemilihan model Tier 3 LLM (`LLM_MODEL_EXTRACT`) berdasarkan evaluasi nyata terhadap 2–3 kandidat pada golden set (F1 bidang inti target ≥ 0,85, halusinasi < 5%, latensi p50 ≤ 6 dtk / p95 ≤ 10 dtk, biaya per ekstraksi wajar) tanpa mengunci nama model di kode produksi.
- Kandidat yang diuji melalui endpoint OpenAI-compatible Google Gemini (`https://generativelanguage.googleapis.com/v1beta/openai`) pada `eval/golden/golden.jsonl` (seed v0, n=20, seed=42; arsip lengkap di `eval/reports/jalur-a-comparison.md`):
  - **A. `gemini-3.5-flash-lite` (cascade `rules,llm`)** — F1 inti **0,9105**, F1 17 bidang 0,6874, exact 66,2%, halusinasi **0,00%** (0/224), false fill **0,00%** (0/42), galat LLM **0/20**, latensi p50 **3,23 dtk** / p95 **4,83 dtk**, biaya **\$0,003365/ekstraksi** (~594 ekstraksi per anggaran harian \$2,00).
  - **B. `gemini-3.1-flash-lite` (cascade `rules,llm`)** — F1 inti **0,8935**, F1 17 bidang 0,6766, exact 64,4%, halusinasi 0,00%, false fill 0,00%, galat LLM 1/20, p50 1,61 dtk / p95 5,71 dtk, biaya \$0,001330/ekstraksi. Lebih murah, tetapi memiliki jadwal sunset menuju `gemini-3.5-flash-lite` dan F1 inti sedikit lebih rendah.
  - **C. `gemini-3-flash-preview` (cascade `rules,llm`)** — F1 inti 0,7152, galat/timeout LLM **15/20** (timeout klien 20 dtk), p50 13,84 dtk / p95 60,28 dtk (gagal target latensi).
  - **Catatan kandidat gugur:** `gemini-2.5-flash-lite` & `gemini-2.5-flash` mengembalikan HTTP 404 (dihentikan untuk pengguna baru oleh penyedia); `gemini-3.5-flash` melewati batas timeout 20 dtk pada probe awal.
  - **Ablasi (`docs/09` §5):** pada `gemini-3.5-flash-lite`, cascade `rules,llm` unggul atas `rules` saja (F1 inti 0,9105 vs 0,5903) **dan** atas `llm` saja (F1 inti 0,9105 vs 0,8605; false fill 0,00% vs 2,38%; galat 0/20 vs 2/20; biaya 12,7% lebih hemat \$0,003365 vs \$0,003857).
- Keputusan: **Opsi A (`gemini-3.5-flash-lite`)** sebagai nilai konfigurasi `LLM_MODEL_EXTRACT` untuk Jalur A, dengan `gemini-3.1-flash-lite` sebagai cadangan hemat biaya selama masih tersedia.
- Alasan: satu-satunya kandidat aktif jangka panjang dengan **0/20 galat**, F1 bidang inti tertinggi (**0,9105**, melampaui target 0,85 pada 4 dari 5 bidang inti: `deadline=1,0000`, `min_gpa=1,0000`, `accepted_majors=0,9176`, `min_semester=0,9143`), halusinasi & false fill **0,00%**, serta memenuhi target latensi p50 ≤ 6 dtk dan p95 ≤ 10 dtk dengan biaya ~0,34 sen USD per ekstraksi.
- Konsekuensi:
  - Nama model tetap dibaca dari env `LLM_MODEL_EXTRACT` (tidak di-hardcode di kode); `packages/ai/src/internsync_ai/llm/pricing.py` menambahkan tarif standar Gemini dan normalisasi prefix `models/` agar `UsageService` mencatat biaya akurat.
  - `required_documents` di cascade masih F1 0,7207 (cenderung over-extract dokumen opsional) dan bidang non-inti (mis. `benefits`, `location`, `field_area`) tidak selalu diminta ke Tier 3 karena `pipeline.needs_tier3()` hanya memicu pada 8 `CORE_FIELDS` — dicatat untuk penyempurnaan setelah Fase 7.3.
  - Wajib menjalankan ulang `eval/harness.py` pada golden set penuh (100–150 lowongan berlabel ganda) setelah Fase 7.3 dan memperbarui ADR ini bila hasil berubah.
