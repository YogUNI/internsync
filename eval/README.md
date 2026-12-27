# eval/

Infrastruktur evaluasi dan golden set INTERNSYNC (`docs/09-pengujian-evaluasi.md`, `docs/10-rencana-eksekusi.md` Fase 7).

## Berkas utama
- `golden/schema.json` — JSON Schema Draft 2020-12 untuk setiap baris JSONL (17 bidang `schema/extraction.schema.json`, status `ditemukan | tidak_disebutkan | ambigu`).
- `golden/golden.jsonl` — golden set berlabel manual (saat ini **seed v0: 20 lowongan** beragam dari 20 organisasi berbeda, mencakup 4 format `paragraf | daftar | poster | tabel` dan 3 bahasa `id | en | mixed`; siap diperluas ke 100–150 lowongan berlabel ganda pada Fase 7.3). **Tidak pernah dipakai melatih model.**
- `golden/smoke.jsonl` — subset smoke 20 lowongan untuk CI cepat (`make eval-smoke` di Fase 7.2).
- `golden/GOLDEN.sha256` — kunci integritas SHA-256 atas `golden.jsonl` dan `smoke.jsonl`. CI gagal bila berkas diubah tanpa memperbarui kunci (perubahan isi golden set wajib ADR sesuai `docs/09` §3).
- `golden/skill_pairs.jsonl` & `golden/SKILL_PAIRS.sha256` — 100 pasangan `(keterampilan profil, keterampilan syarat)` berlabel manual (25 `exact_alias`, 25 `semantic_close`, 30 `hard_negative`, 20 `unrelated`) terkunci SHA-256 untuk penyetelan ambang kecocokan keterampilan (Fase 7.6).
- `skill_eval.py` — validator `SKILL_PAIRS.sha256`, evaluator `alias-only`, dan sapuan ambang cosine embedding (`--check`, `--sweep-vectors`, `--out-prefix`).
- `reports/skill-matching-tuning.{json,md}` — laporan perbandingan `alias-only` vs `intfloat/multilingual-e5-small` vs `paraphrase-multilingual-MiniLM-L12-v2` (dasar ADR 0012).
- `loader.py` — pemuat, validator Pydantic v2 + JSON Schema, pemeriksa `GOLDEN.sha256`, dan pemeriksa disjoint organisasi (`check_org_disjoint`).
- `metrics.py` — perhitungan deterministik exact match, F1 per bidang (17 bidang + 5 bidang inti `docs/09` §4), halusinasi kutipan, false fill, koreksi pengguna (opsional), latensi p50/p95, biaya USD, pengelompokan kasus gagal per format/bahasa, gerbang regresi, dan renderer laporan Markdown.
- `harness.py` — CLI evaluasi (`--set`, `--tiers`, `--seed`, `--pipeline-version`, `--baseline`, `--max-f1-drop`, `--max-hallucination`, `--corrections`, `--model`) yang menjalankan pipeline pada golden set dan menulis `reports/<pipeline_version>.{json,md}`.
- `reports/0.1.0-rules-smoke.{json,md}` & `reports/smoke-baseline.json` — laporan baseline Tier 1 (`rules`) pada 20 lowongan smoke dan berkas pembanding regresi CI.
- `reports/0.1.0-cascade-gemini-*.{json,md}`, `reports/0.1.0-llm-gemini-3.5-flash-lite.{json,md}`, & `reports/jalur-a-comparison.md` — arsip benchmark nyata Jalur A (3 kandidat Gemini + ablasi `rules` vs `llm` vs `rules,llm`; dasar ADR 0011).
- `inter_annotator.py` — pengukur **Cohen's kappa** antar 2 pelabel ganda, pengekspor daftar selisih adjudikasi, dan konverter spreadsheet `templates/annotation_template.csv` → JSONL tervalidasi (`docs/annotation-guide.md`, Fase 7.3).
- `eligibility_eval.py` — evaluasi mesin kelayakan deterministik melawan 2 pakar (`templates/eligibility_expert_template.jsonl`), menghasilkan akurasi, Cohen's kappa, matriks kebingungan 3×3, dan precision/recall `belum_layak` (`docs/09` §6).
- `poster_eval.py` — harness benchmark ekstraksi poster multimodal (`extract_from_image()`, `docs/03` §3.6) mengukur F1, false fill, latensi, dan biaya USD.
- `tests/` — `test_loader.py`, `test_metrics.py`, `test_harness.py`, `test_skill_eval.py`, `test_inter_annotator.py`, `test_eligibility_eval.py`, `test_poster_eval.py`.

## Format setiap baris JSONL
```json
{
  "id": "g-001",
  "source_ref": "seed:v0-handcrafted-001",
  "org": "PT Aksara Media Nusantara",
  "lang": "id",
  "format": "daftar",
  "text": "...",
  "labels": {
    "position": {"value": "Public Relations Intern", "status": "ditemukan"},
    "min_gpa": {"value": 3.0, "status": "ditemukan"},
    "start_date": {"value": null, "status": "tidak_disebutkan"}
  }
}
```
Aturan validasi ketat:
1. Seluruh 17 bidang dari `JOB_REQUIREMENT_FIELDS` wajib ada dan tidak boleh ada bidang tak dikenal.
2. `status == "tidak_disebutkan"` wajib memiliki `value: null`; `status == "ditemukan"` wajib memiliki `value` non-null sesuai tipe (`YYYY-MM-DD` untuk tanggal, `0.0..4.0` untuk `min_gpa`, `1..14 | "akhir"` untuk `min_semester`, `> 0` untuk `duration_months`, enum ketat untuk `work_mode` & `program_type`).
3. Golden set tidak pernah dipra-label oleh LLM (`docs/09` §3).

## Perintah
```bash
cd eval
uv sync --frozen
uv run pytest -q
uv run ruff check .
uv run mypy
uv run python loader.py --check
uv run python skill_eval.py --check
```

Menjalankan harness evaluasi & gerbang regresi (`Makefile`):
```bash
# Smoke 20 lowongan (Tier 1 deterministik + gerbang regresi CI, biaya $0)
make eval-smoke

# Golden set penuh (Tier 1)
make eval-full

# Ablasi / cascade dengan LLM (membutuhkan LLM_API_KEY & LLM_BASE_URL di env)
cd eval && uv run python harness.py --set golden --tiers rules,llm --model gemini-3.5-flash-lite --delay-ms 300

# Susun tabel perbandingan Markdown dari beberapa laporan JSON
cd eval && uv run python harness.py --compare reports/0.1.0-rules-smoke.json reports/0.1.0-cascade-gemini-3.5-flash-lite.json --compare-out reports/jalur-a-comparison.md
```

Memperbarui `GOLDEN.sha256` **hanya** boleh dilakukan setelah keputusan ADR (mis. ekspansi 7.3):
```bash
cd eval && uv run python loader.py --write-lock
```
