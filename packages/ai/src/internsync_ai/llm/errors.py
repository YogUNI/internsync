"""Errors raised by the LLM layer."""

from __future__ import annotations


class LLMError(Exception):
    """Base class for LLM failures."""


class LLMUnavailable(LLMError):
    """Network, timeout, or repeated 429/5xx — the caller may fall back to Tier 1."""

    code = "llm_unavailable"


class BudgetExhausted(LLMError):
    """Daily spend limit reached; the caller must fall back to Tier 1."""

    code = "budget_exhausted"


class LLMResponseError(LLMError):
    """Provider returned an error we should not retry (4xx or malformed body)."""


class UnknownModelPrice(LLMError):
    """No price configured for the requested model."""