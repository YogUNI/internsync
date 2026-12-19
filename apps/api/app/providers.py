"""Provider wiring: LLM client and usage accounting from settings (docs/10 3.6)."""

from __future__ import annotations

from internsync_ai.llm import LLMClient, OpenAICompatibleClient, UsageService

from app.config import Settings
from app.usage_store import SupabaseUsageStore


def build_llm_client(settings: Settings) -> LLMClient | None:
    """`None` when unconfigured — the router then degrades to Tier 1–2."""
    if not settings.llm_api_key or not settings.llm_model_extract:
        return None
    return OpenAICompatibleClient(
        api_key=settings.llm_api_key,
        model=settings.llm_model_extract,
        base_url=settings.llm_base_url,
    )


def build_usage_service(settings: Settings) -> UsageService | None:
    if not (settings.supabase_url and settings.supabase_service_role_key):
        return None
    return UsageService(
        SupabaseUsageStore(settings),
        daily_budget_usd=settings.llm_daily_budget_usd,
    )
