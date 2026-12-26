"""LLM usage persistence: one row per call in `public.llm_usage` (docs/04 §4)."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime

from internsync_ai.llm import UsageRecord, UsageStore

from app.config import Settings
from app.db import SupabaseAdmin, SupabaseError

DEFAULT_USAGE_CACHE_TTL_SECONDS = 10.0


class SupabaseUsageStore(UsageStore):
    """Implements the AI-layer store protocol against Supabase.

    Uses the `llm_spent_today_usd()` Postgres RPC with a short UTC-date-scoped
    TTL cache so budget enforcement automatically resets at 00:00 UTC and stays
    fresh across multi-worker deployments without hitting PostgREST's 1000-row cap.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        admin: SupabaseAdmin | None = None,
        cache_ttl_seconds: float = DEFAULT_USAGE_CACHE_TTL_SECONDS,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self._settings = settings
        self._admin: SupabaseAdmin | None = admin
        self._owns_admin = admin is None
        self._cache_ttl = cache_ttl_seconds
        self._clock = clock or (lambda: datetime.now(UTC))
        self._cached_day: date | None = None
        self._cached_at: datetime | None = None
        self._cached_total: float | None = None

    def _db(self) -> SupabaseAdmin:
        if self._admin is None:
            self._admin = SupabaseAdmin(self._settings)
        return self._admin

    async def _query_today_usd(self, now: datetime) -> float:
        db = self._db()
        try:
            total = await db.rpc("llm_spent_today_usd", {})
            return float(total or 0.0)
        except SupabaseError:
            # Graceful fallback if the RPC migration has not been applied yet.
            start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            rows = await db.select(
                "llm_usage",
                params={"created_at": f"gte.{start.isoformat()}", "select": "cost_usd"},
            )
            return sum(float(row.get("cost_usd") or 0.0) for row in rows)

    async def spent_today_usd(self) -> float:
        now = self._clock().astimezone(UTC)
        today = now.date()
        if (
            self._cached_total is not None
            and self._cached_day == today
            and self._cached_at is not None
            and (now - self._cached_at).total_seconds() < self._cache_ttl
        ):
            return self._cached_total

        total = await self._query_today_usd(now)
        self._cached_day = today
        self._cached_at = now
        self._cached_total = total
        return total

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
        now = self._clock().astimezone(UTC)
        if self._cached_total is not None and self._cached_day == now.date():
            self._cached_total += record.cost_usd
        else:
            self._cached_day = None
            self._cached_at = None
            self._cached_total = None

    async def close(self) -> None:
        if self._admin is not None and self._owns_admin:
            await self._admin.aclose()
            self._admin = None


def zero_uuid() -> uuid.UUID:
    return uuid.UUID(int=0)
