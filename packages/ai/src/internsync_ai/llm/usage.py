"""Daily LLM spend tracking and budget enforcement (docs/10 3.6)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, runtime_checkable

from .errors import BudgetExhausted, UnknownModelPrice
from .pricing import DEFAULT_PRICES, Price, cost_usd, resolve_price
from .types import LLMResult


@dataclass(frozen=True)
class UsageRecord:
    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float
    kind: str = "extract"


@runtime_checkable
class UsageStore(Protocol):
    """Async persistence boundary; the API implements it over `llm_usage`."""

    async def spent_today_usd(self) -> float: ...

    async def record(self, record: UsageRecord) -> None: ...


class InMemoryUsageStore:
    """Test/dev store exposing the async protocol over a list."""

    def __init__(self, spent_usd: float = 0.0) -> None:
        self.records: list[UsageRecord] = []
        self._spent_override = spent_usd

    async def spent_today_usd(self) -> float:
        return self._spent_override + sum(record.cost_usd for record in self.records)

    async def record(self, record: UsageRecord) -> None:
        self.records.append(record)


class UsageService:
    def __init__(
        self,
        store: UsageStore,
        *,
        daily_budget_usd: float,
        prices: dict[str, Price] | None = None,
    ) -> None:
        self._store = store
        self._budget = daily_budget_usd
        self._prices = prices if prices is not None else DEFAULT_PRICES

    async def remaining_usd(self) -> float:
        return max(0.0, self._budget - await self.spent_today_usd())

    async def ensure_budget(self) -> None:
        if await self.spent_today_usd() >= self._budget:
            raise BudgetExhausted()

    async def spent_today_usd(self) -> float:
        return await self._store.spent_today_usd()

    def price_for(self, model: str) -> Price:
        price = resolve_price(model, self._prices)
        if price is None:
            raise UnknownModelPrice(model)
        return price

    async def record(self, result: LLMResult, *, kind: str = "extract") -> UsageRecord:
        price = self.price_for(result.model)
        record = UsageRecord(
            model=result.model,
            input_tokens=result.input_tokens,
            output_tokens=result.output_tokens,
            cost_usd=cost_usd(price, result.input_tokens, result.output_tokens),
            kind=kind,
        )
        await self._store.record(record)
        return record