# eval/
- `golden/golden.jsonl` — golden set berlabel (dikunci dengan `GOLDEN.sha256`; tidak pernah dipakai melatih).
- `harness.py` — menjalankan pipeline pada golden set (lihat `docs/09` dan `docs/10` Fase 7).
- `reports/` — laporan per versi pipeline (`<pipeline_version>.json|.md`).
Perintah: `make eval-smoke` (20 lowongan), `make eval-full` (golden set penuh).
