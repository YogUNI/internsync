"""HTTP status codes owned by the AI layer, kept out of the transport code."""

from __future__ import annotations

from internsync_ai.llm import errors

# 502: the provider is unreachable after retries.
LLM_UNAVAILABLE = errors.LLMUnavailable.code
# 503: the daily budget is gone, so we degrade to Tier 1–2 (docs/05 §1).
BUDGET_EXHAUSTED = errors.BudgetExhausted.code

STATUS_BY_CODE: dict[str, int] = {
    LLM_UNAVAILABLE: 502,
    BUDGET_EXHAUSTED: 503,
    "link_unreadable": 422,
}


def problem_for_ai_error(exc: Exception) -> tuple[int, str]:
    """Return `(status, code)` for a raised AI-layer error."""
    code = str(getattr(exc, "code", "") or LLM_UNAVAILABLE)
    return STATUS_BY_CODE.get(code, 502), code
