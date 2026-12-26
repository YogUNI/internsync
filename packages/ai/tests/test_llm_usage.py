"""Tests for LLM pricing, usage budget, and the fake client (docs/10 3.6)."""

from __future__ import annotations

import pytest

from internsync_ai.llm import (
    DEFAULT_PRICES,
    BudgetExhausted,
    FakeLLMClient,
    InMemoryUsageStore,
    LLMResult,
    LLMUnavailable,
    Price,
    UnknownModelPrice,
    UsageService,
    cost_usd,
    normalize_model_name,
    resolve_price,
)


def test_cost_math() -> None:
    price = Price(input_per_mtok=0.15, output_per_mtok=0.60)
    assert cost_usd(price, 1_000_000, 0) == pytest.approx(0.15)
    assert cost_usd(price, 0, 1_000_000) == pytest.approx(0.60)
    assert cost_usd(price, 1000, 500) == pytest.approx(0.00045)


async def test_usage_records_cost_and_remaining() -> None:
    store = InMemoryUsageStore()
    service = UsageService(store, daily_budget_usd=2.0, prices={"m": Price(1.0, 2.0)})
    record = await service.record(
        LLMResult(text="{}", model="m", input_tokens=1_000_000, output_tokens=0)
    )
    assert record.cost_usd == pytest.approx(1.0)
    assert await service.remaining_usd() == pytest.approx(1.0)
    assert len(store.records) == 1


async def test_budget_exhausted_after_spend() -> None:
    store = InMemoryUsageStore()
    service = UsageService(store, daily_budget_usd=2.0, prices={"m": Price(1.0, 2.0)})
    await service.ensure_budget()
    await service.record(
        LLMResult(text="{}", model="m", input_tokens=1_000_000, output_tokens=500_000)
    )
    with pytest.raises(BudgetExhausted) as excinfo:
        await service.ensure_budget()
    assert excinfo.value.code == "budget_exhausted"


async def test_budget_exhausted_when_already_spent_today() -> None:
    store = InMemoryUsageStore(spent_usd=2.5)
    service = UsageService(store, daily_budget_usd=2.0, prices={"m": Price(1.0, 2.0)})
    assert await service.remaining_usd() == 0.0
    with pytest.raises(BudgetExhausted):
        await service.ensure_budget()


async def test_unknown_model_has_no_price() -> None:
    service = UsageService(InMemoryUsageStore(), daily_budget_usd=1.0, prices={})
    with pytest.raises(UnknownModelPrice):
        await service.record(LLMResult(text="{}", model="tidak-dikenal"))


async def test_fake_client_returns_queued_results_and_records_calls() -> None:
    fake = FakeLLMClient(
        [
            LLMResult(
                text='{"position": "PR Intern"}',
                model="fake",
                input_tokens=10,
                output_tokens=5,
            )
        ]
    )
    result = await fake.extract({"type": "object"}, {"system": "s", "user": "u"})
    assert result.text == '{"position": "PR Intern"}'
    assert fake.calls[0]["kind"] == "extract"
    assert fake.calls[0]["prompt_vars"] == {"system": "s", "user": "u"}

    with pytest.raises(LLMUnavailable):
        await fake.chat([{"role": "user", "content": "halo"}])


async def test_gemini_default_prices_and_models_prefix_normalization() -> None:
    assert normalize_model_name("models/gemini-2.5-flash-lite") == "gemini-2.5-flash-lite"
    assert resolve_price("models/gemini-3.5-flash-lite") == DEFAULT_PRICES["gemini-3.5-flash-lite"]

    store = InMemoryUsageStore()
    service = UsageService(store, daily_budget_usd=2.0)
    record = await service.record(
        LLMResult(
            text="{}",
            model="models/gemini-2.5-flash-lite",
            input_tokens=100_000,
            output_tokens=50_000,
        )
    )
    # 0.1M * 0.10 + 0.05M * 0.40 = 0.01 + 0.02 = 0.03
    assert record.cost_usd == pytest.approx(0.03)