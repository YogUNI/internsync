SUPABASE ?= npx --yes supabase@3.6.0

.PHONY: help dev build test lint typecheck eval-smoke eval-full db-reset db-types api-types

help:
	@echo "dev build test lint typecheck eval-smoke eval-full db-reset db-types api-types"

dev:
	pnpm --filter web dev

build:
	pnpm --filter web build

test:
	pnpm --filter web test
	cd apps/api && uv run pytest
	cd packages/ai && uv run pytest

lint:
	pnpm --filter web lint
	pnpm --filter web check:tokens
	cd apps/api && uv run ruff check . && uv run mypy app
	cd packages/ai && uv run ruff check .

typecheck:
	pnpm --filter web typecheck
	cd apps/api && uv run mypy app

eval-smoke:
	cd eval && uv run python harness.py --set smoke --tiers rules --seed 42 --pipeline-version smoke.local --baseline reports/smoke-baseline.json

eval-full:
	cd eval && uv run python harness.py --set golden --tiers rules --seed 42

db-reset:
	$(SUPABASE) db reset

db-types:
	$(SUPABASE) gen types typescript > apps/web/lib/supabase/database.types.ts

# Regenerate the FastAPI contract and the typed client (docs/10 3.10).
api-types:
	cd apps/api && uv run python -c "import json,sys; from app.main import app; json.dump(app.openapi(), sys.stdout, indent=2, ensure_ascii=False)" > ../web/lib/api/openapi.json
	pnpm --filter web gen:api