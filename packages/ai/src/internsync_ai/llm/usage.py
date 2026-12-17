"""Daily LLM spend tracking and budget enforcement (docs/10 3.6)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from .errors import BudgetExhausted, UnknownModelPrice
from .pricing import DEFAULT_PRICES, Price, cost_usd
from .types import LLMResult


@dataclass(frozen=True)
class UsageRecord:
    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float


class UsageStore(Protocol):
    """Persistence boundary; the API implements it with `llm_usage`."""

    def spent_today_usd(self) -> float: ...

    def record(self, record: UsageRecord) -> None: ...


class InMemoryUsageStore:
    def __init__(self) -> None:
        self.records: list[UsageRecord] = []

    def spent_today_usd(self) -> float:
        return sum(record.cost_usd for record in self.records)

    def record(self, record: UsageRecord) -> None:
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

    def remaining_usd(self) -> float:
        return max(0.0, self._budget - self._store.spent_today_usd())

    def ensure_budget(self) -> None:
        if self._store.spent_today_usd() >= self._budget:
            raise BudgetExhausted()

    def price_for(self, model: str) -> Price:
        try:
            return self._prices[model]
        except KeyError as exc:
            raise UnknownModelPrice(model) from exc

    def record(self, result: LLMResult) -> UsageRecord:
        price = self.price_for(result.model)
        record = UsageRecord(
            model=result.model,
            input_tokens=result.input_tokens,
            output_tokens=result.output_tokens,
            cost_usd=cost_usd(price, result.input_tokens, result.output_tokens),
        )
        self._store.record(record)
        return record