"""Gate for the AI pipeline: budget, cost and latency accounting (docs/10 3.8)."""

from __future__ import annotations

from collections.abc import Awaitable
from dataclasses import dataclass
from typing import Any

from internsync_ai.llm import LLMClient, UsageService
from internsync_ai.llm import errors as llm_errors

from app.errors import ProblemError
from app.errors_from_ai import STATUS_BY_CODE
from app.logging import get_logger

_logger = get_logger("internsync.ai_gate")


@dataclass(frozen=True)
class GateDecision:
    """Whether the paid tiers may run for this request."""

    allowed: bool
    reason: str = ""


async def decide_gate(usage: UsageService | None) -> GateDecision:
    """Budget exhausted → degrade to Tier 1–2 instead of failing (docs/05 §1)."""
    if usage is None:
        return GateDecision(allowed=True)
    try:
        await usage.ensure_budget()
    except llm_errors.BudgetExhausted:
        return GateDecision(allowed=False, reason=llm_errors.BudgetExhausted.code)
    return GateDecision(allowed=True)


def apply_gate_to_client(client: LLMClient | None, decision: GateDecision) -> LLMClient | None:
    if decision.allowed:
        return client
    return None


def problem_from_ai_error(exc: Exception) -> ProblemError:
    """Map AI-layer errors to documented problem codes and safe Indonesian details."""
    code = str(getattr(exc, "code", "") or "llm_unavailable")
    status = STATUS_BY_CODE.get(code, 502)
    titles = {
        "llm_unavailable": "LLM unavailable",
        "budget_exhausted": "Budget exhausted",
    }
    details = {
        "llm_unavailable": "Pembacaan otomatis sedang bermasalah. Coba lagi sebentar lagi.",
        "budget_exhausted": "Kuota pembacaan otomatis harian sedang penuh.",
    }
    title = titles.get(code, "LLM error")
    detail = details.get(code, "Pembacaan otomatis gagal memproses teks ini.")
    return ProblemError(status, code, title, detail)


def record_usage(
    usage: UsageService | None, results: list[Any], *, kind: str = "extract"
) -> Awaitable[float]:
    """Persist one usage row per LLM call; returns the summed cost."""

    async def _run() -> float:
        if usage is None:
            return 0.0
        total = 0.0
        for result in results:
            try:
                record = await usage.record(result, kind=kind)
                total += record.cost_usd
            except llm_errors.UnknownModelPrice:
                _logger.warning(
                    "ai_gate.unknown_model_price",
                    kind=kind,
                    model=getattr(result, "model", None),
                )
        return total

    return _run()
