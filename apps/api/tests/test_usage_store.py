"""Tests for SupabaseUsageStore UTC rollover, TTL cache, and RPC sum (Batch 1 P0-04)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from internsync_ai.llm import UsageRecord

from app.config import Settings
from app.db import SupabaseError
from app.usage_store import SupabaseUsageStore


class _FakeAdmin:
    def __init__(self, rpc_values: list[float] | None = None, *, fail_rpc: bool = False) -> None:
        self.rpc_values = list(rpc_values or [0.0])
        self.fail_rpc = fail_rpc
        self.rpc_calls = 0
        self.select_calls = 0
        self.inserted: list[dict[str, Any]] = []

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        assert fn == "llm_spent_today_usd"
        self.rpc_calls += 1
        if self.fail_rpc:
            raise SupabaseError("function not found")
        idx = min(self.rpc_calls - 1, len(self.rpc_values) - 1)
        return self.rpc_values[idx]

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        self.select_calls += 1
        return [{"cost_usd": 0.42}]

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        self.inserted.extend(rows)
        return rows

    async def aclose(self) -> None:
        return None


@pytest.mark.asyncio
async def test_usage_store_uses_rpc_and_caches_within_ttl() -> None:
    now = datetime(2026, 12, 26, 10, 0, 0, tzinfo=UTC)
    fake = _FakeAdmin([0.75, 1.25])
    store = SupabaseUsageStore(
        Settings(),
        admin=fake,  # type: ignore[arg-type]
        cache_ttl_seconds=10.0,
        clock=lambda: now,
    )

    assert await store.spent_today_usd() == pytest.approx(0.75)
    assert await store.spent_today_usd() == pytest.approx(0.75)
    assert fake.rpc_calls == 1

    # After TTL expires on the same day, it refreshes from DB (multi-worker sync).
    now = now + timedelta(seconds=11)
    assert await store.spent_today_usd() == pytest.approx(1.25)
    assert fake.rpc_calls == 2


@pytest.mark.asyncio
async def test_usage_store_resets_across_utc_midnight() -> None:
    now = datetime(2026, 12, 26, 23, 59, 58, tzinfo=UTC)
    fake = _FakeAdmin([2.0, 0.0])
    store = SupabaseUsageStore(
        Settings(),
        admin=fake,  # type: ignore[arg-type]
        cache_ttl_seconds=60.0,
        clock=lambda: now,
    )

    assert await store.spent_today_usd() == pytest.approx(2.0)
    assert fake.rpc_calls == 1

    # 3 seconds later is a new UTC day -> must re-query even inside TTL!
    now = datetime(2026, 12, 27, 0, 0, 1, tzinfo=UTC)
    assert await store.spent_today_usd() == pytest.approx(0.0)
    assert fake.rpc_calls == 2


@pytest.mark.asyncio
async def test_usage_store_record_updates_current_day_cache() -> None:
    now = datetime(2026, 12, 26, 12, 0, 0, tzinfo=UTC)
    fake = _FakeAdmin([0.50])
    store = SupabaseUsageStore(
        Settings(),
        admin=fake,  # type: ignore[arg-type]
        cache_ttl_seconds=30.0,
        clock=lambda: now,
    )
    assert await store.spent_today_usd() == pytest.approx(0.50)

    await store.record(
        UsageRecord(
            model="gemini-3.5-flash-lite",
            input_tokens=100,
            output_tokens=50,
            cost_usd=0.05,
            kind="extract",
        )
    )
    assert await store.spent_today_usd() == pytest.approx(0.55)
    assert fake.rpc_calls == 1
    assert len(fake.inserted) == 1


@pytest.mark.asyncio
async def test_usage_store_falls_back_to_select_if_rpc_missing() -> None:
    fake = _FakeAdmin(fail_rpc=True)
    store = SupabaseUsageStore(Settings(), admin=fake)  # type: ignore[arg-type]
    assert await store.spent_today_usd() == pytest.approx(0.42)
    assert fake.rpc_calls == 1
    assert fake.select_calls == 1
