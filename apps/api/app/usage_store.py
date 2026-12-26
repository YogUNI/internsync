"""LLM usage persistence: one row per call in `public.llm_usage` (docs/04 §4)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from internsync_ai.llm import UsageRecord, UsageStore

from app.config import Settings
from app.db import SupabaseAdmin


class SupabaseUsageStore(UsageStore):
    """Implements the AI-layer store protocol against Supabase."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._admin: SupabaseAdmin | None = None
        self._today: float | None = None

    def _db(self) -> SupabaseAdmin:
        if self._admin is None:
            self._admin = SupabaseAdmin(self._settings)
        return self._admin

    async def spent_today_usd(self) -> float:
        if self._today is not None:
            return self._today
        start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        rows = await self._db().select(
            "llm_usage",
            params={"created_at": f"gte.{start.isoformat()}", "select": "cost_usd"},
        )
        self._today = sum(float(row.get("cost_usd") or 0) for row in rows)
        return self._today

    async def record(self, record: UsageRecord) -> None:
        await self._db().insert(
            "llm_usage",
            [
                {
                    "kind": record.kind,
                    "model": record.model,
                    "input_tokens": record.input_tokens,
                    "output_tokens": record.output_tokens,
                    "cost_usd": record.cost_usd,
                }
            ],
        )
        if self._today is not None:
            self._today += record.cost_usd

    async def close(self) -> None:
        if self._admin is not None:
            await self._admin.aclose()
            self._admin = None


def zero_uuid() -> uuid.UUID:
    return uuid.UUID(int=0)