"""Integration test for public.llm_spent_today_usd() RPC against live Supabase (Batch 1 P0-04)."""

from __future__ import annotations

import pytest
from internsync_ai.llm import UsageRecord

from app.db import SupabaseAdmin
from app.usage_store import SupabaseUsageStore

from .conftest import needs_supabase, settings

pytestmark = needs_supabase


async def test_llm_spent_today_rpc_sums_today_usage(admin: SupabaseAdmin) -> None:
    store = SupabaseUsageStore(settings(), admin=admin, cache_ttl_seconds=0.0)
    before = await store.spent_today_usd()

    await store.record(
        UsageRecord(
            model="gemini-3.5-flash-lite",
            input_tokens=500,
            output_tokens=200,
            cost_usd=0.012345,
            kind="extract",
        )
    )

    after = await store.spent_today_usd()
    assert after - before == pytest.approx(0.012345, abs=1e-6)
