# packages/ai — `internsync_ai`

Pustaka pipeline AI INTERNSYNC: pra-pemrosesan, normalizer, aturan Tier 1, Tier 3 LLM, kecocokan
keterampilan, mesin kelayakan deterministik, pembangkit peta persiapan, dan harness evaluasi.
Fungsi murni tanpa I/O untuk logika inti; `eligibility` tidak boleh mengimpor modul LLM.

## Struktur

```
packages/ai/
├─ src/internsync_ai/
│  ├─ models.py        # Evidence, Field[T], JobRequirements, empty_requirements()
│  ├─ preprocess/
│  ├─ normalize/
│  ├─ tier1_rules/
│  ├─ tier3_llm/
│  ├─ skills/
│  ├─ eligibility/
│  ├─ plan/
│  └─ eval/
└─ tests/
```

## Perintah

```bash
cd packages/ai
uv sync
uv run pytest
uv run ruff check .
uv run mypy src
```

Dipakai API sebagai dependensi editable: `cd apps/api && uv add --editable ../../packages/ai`.
