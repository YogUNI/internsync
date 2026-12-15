# apps/api — INTERNSYNC API (FastAPI)

Backend engine INTERNSYNC: FastAPI + Pydantic v2 + SQLAlchemy async + PyJWT. Python 3.12 (dikunci
lewat `.python-version`), manajer paket `uv`.

## Menjalankan

```bash
cd apps/api
uv sync
cp .env.example .env          # isi nilai lokal; jangan commit
uv run uvicorn app.main:app --reload
```

- `GET /healthz` → `{"status":"ok"}`
- `GET /readyz` → `{"status":"ok"}`
- OpenAPI: `http://localhost:8000/openapi.json`

## Tes dan pemeriksaan

```bash
uv run pytest
uv run ruff check .
uv run mypy app
```

## Struktur

- `app/main.py` — `create_app()`, CORS dari `ALLOWED_ORIGINS`, router `/v1`, `/healthz`, `/readyz`.
- `app/config.py` — `Settings` (pydantic-settings) untuk semua env di `docs/02` §6.
- `app/errors.py` — `ProblemError` + penangan galat global (`application/problem+json` dengan `code`,
  `status`, `request_id`).
- `app/middleware.py` — `RequestIdMiddleware` (header `x-request-id`).
- `app/routers/` — router versi `/v1`; router fitur ditambahkan per fase.

## Lingkungan

Lihat `.env.example`. Verifikasi JWT memakai `SUPABASE_JWKS_URL` (proyek hosted, ES256) atau
`SUPABASE_JWT_SECRET` (stack lokal, HS256) — lihat ADR 0002. Service role key hanya boleh ada di
server ini, tidak pernah di web.
