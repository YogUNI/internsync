"""Model pricing and cost calculation in USD (docs/10 3.6, Fase 7.4)."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass


@dataclass(frozen=True)
class Price:
    """USD per one million tokens."""

    input_per_mtok: float
    output_per_mtok: float


# Standard paid-tier defaults (USD / 1M tokens); operators may override per provider.
DEFAULT_PRICES: dict[str, Price] = {
    "gpt-4o-mini": Price(0.15, 0.60),
    "gpt-4.1-mini": Price(0.40, 1.60),
    "gpt-4.1": Price(2.00, 8.00),
    "gemini-2.5-flash-lite": Price(0.10, 0.40),
    "gemini-2.5-flash": Price(0.30, 2.50),
    "gemini-3-flash-preview": Price(0.50, 3.00),
    "gemini-3.1-flash-lite": Price(0.25, 1.50),
    "gemini-3.5-flash-lite": Price(0.30, 2.50),
    "gemini-3.5-flash": Price(1.50, 9.00),
}


def normalize_model_name(model: str) -> str:
    """Strip whitespace and provider prefixes such as Gemini's `models/`."""
    cleaned = model.strip()
    if cleaned.startswith("models/"):
        return cleaned.removeprefix("models/")
    return cleaned


def resolve_price(
    model: str,
    prices: Mapping[str, Price] = DEFAULT_PRICES,
) -> Price | None:
    """Look up a model's price using exact match or normalized name."""
    if model in prices:
        return prices[model]
    normalized = normalize_model_name(model)
    return prices.get(normalized)


def cost_usd(price: Price, input_tokens: int, output_tokens: int) -> float:
    return (
        input_tokens / 1_000_000 * price.input_per_mtok
        + output_tokens / 1_000_000 * price.output_per_mtok
    )
