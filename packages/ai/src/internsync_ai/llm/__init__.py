"""LLM client abstractions, pricing, and usage accounting (docs/10 3.6)."""

from .errors import (
    BudgetExhausted,
    LLMResponseError,
    LLMUnavailable,
    UnknownModelPrice,
)
from .fake import FakeLLMClient
from .openai_compatible import OpenAICompatibleClient
from .pricing import (
    DEFAULT_PRICES,
    Price,
    cost_usd,
    normalize_model_name,
    resolve_price,
)
from .types import LLMClient, LLMResult
from .usage import InMemoryUsageStore, UsageRecord, UsageService, UsageStore

__all__ = [
    "DEFAULT_PRICES",
    "BudgetExhausted",
    "FakeLLMClient",
    "InMemoryUsageStore",
    "LLMClient",
    "LLMResponseError",
    "LLMResult",
    "LLMUnavailable",
    "OpenAICompatibleClient",
    "Price",
    "UnknownModelPrice",
    "UsageRecord",
    "UsageService",
    "UsageStore",
    "cost_usd",
    "normalize_model_name",
    "resolve_price",
]