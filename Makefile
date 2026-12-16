SUPABASE ?= npx --yes supabase@3.6.0

.PHONY: help dev build test lint typecheck eval-smoke eval-full db-reset db-types

help:
	@echo "dev build test lint typecheck eval-smoke eval-full db-reset db-types"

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
	cd eval && uv run python harness.py --set smoke

eval-full:
	cd eval && uv run python harness.py --set golden

db-reset:
	$(SUPABASE) db reset

db-types:
	$(SUPABASE) gen types typescript > apps/web/lib/supabase/database.types.ts