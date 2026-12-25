# eval/

Infrastruktur evaluasi dan golden set INTERNSYNC (`docs/09-pengujian-evaluasi.md`, `docs/10-rencana-eksekusi.md` Fase 7).

## Berkas utama
- `golden/schema.json` — JSON Schema Draft 2020-12 untuk setiap baris JSONL (17 bidang `schema/extraction.schema.json`, status `ditemukan | tidak_disebutkan | ambigu`).
- `golden/golden.jsonl` — golden set berlabel manual (saat ini **seed v0: 20 lowongan** beragam dari 20 organisasi berbeda, mencakup 4 format `paragraf | daftar | poster | tabel` dan 3 bahasa `id | en | mixed`; siap diperluas ke 100–150 lowongan berlabel ganda pada Fase 7.3). **Tidak pernah dipakai melatih model.**
- `golden/smoke.jsonl` — subset smoke 20 lowongan untuk CI cepat (`make eval-smoke` di Fase 7.2).
- `golden/GOLDEN.sha256` — kunci integritas SHA-256 atas `golden.jsonl` dan `smoke.jsonl`. CI gagal bila berkas diubah tanpa memperbarui kunci (perubahan isi golden set wajib ADR sesuai `docs/09` §3).
- `loader.py` — pemuat, validator Pydantic v2 + JSON Schema, pemeriksa `GOLDEN.sha256`, dan pemeriksa disjoint organisasi (`check_org_disjoint`).
- `tests/test_loader.py` — tes unit untuk kunci SHA-256, skema, validasi tipe/status, duplikat ID, dan disjoint organisasi.
- `harness.py` — *(menyusul di Fase 7.2)* menjalankan pipeline pada golden set dan menulis laporan ke `reports/<pipeline_version>.{json,md}`.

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
```

Memperbarui `GOLDEN.sha256` **hanya** boleh dilakukan setelah keputusan ADR (mis. ekspansi 7.3):
```bash
cd eval && uv run python loader.py --write-lock
```
