# syntax=docker/dockerfile:1
# INTERNSYNC API image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t internsync-api .
FROM python:3.12-slim AS builder

COPY --from=ghcr.io/astral-sh/uv:0.12.16 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app
COPY schema /app/schema
COPY prompts /app/prompts
COPY copy /app/copy
COPY packages/ai /app/packages/ai
COPY apps/api/pyproject.toml apps/api/uv.lock apps/api/README.md /app/apps/api/
COPY apps/api/app /app/apps/api/app

WORKDIR /app/apps/api
RUN uv sync --frozen --no-dev

FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH="/app/apps/api/.venv/bin:$PATH"

RUN useradd --create-home --uid 10001 --user-group app

WORKDIR /app/apps/api
COPY --from=builder --chown=app:app /app /app

USER app
EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--no-access-log"]