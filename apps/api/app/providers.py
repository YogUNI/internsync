"""Provider wiring: LLM client, optional Tier 2 NER, and usage accounting (docs/10 3.6)."""

from __future__ import annotations

import logging

from internsync_ai.assistant import AssistantRouterFn, load_assistant_onnx_router
from internsync_ai.llm import LLMClient, OpenAICompatibleClient, UsageService
from internsync_ai.pipeline import Tier2Fn
from internsync_ai.tier2_ner.onnx_runner import load_ner_model

from app.config import Settings
from app.usage_store import SupabaseUsageStore

logger = logging.getLogger("internsync.providers")


def build_llm_client(settings: Settings) -> LLMClient | None:
    """`None` when unconfigured — the router then degrades to Tier 1–2."""
    default_model = settings.llm_model_extract or settings.llm_model_dialog
    keys = settings.llm_api_keys_list
    if not keys or not default_model:
        return None
    return OpenAICompatibleClient(
        api_keys=keys,
        model=default_model,
        base_url=settings.llm_base_url,
    )


def build_ner_model(settings: Settings) -> Tier2Fn | None:
    """Load optional local ONNX NER model fail-safely; never crashes API startup."""
    path = settings.ner_model_path.strip()
    if not path:
        return None
    try:
        return load_ner_model(path)
    except (FileNotFoundError, RuntimeError, ValueError, OSError) as exc:
        logger.warning(
            "ner_model_load_failed",
            extra={"reason": type(exc).__name__, "path": path},
        )
        return None


def build_assistant_router(settings: Settings) -> AssistantRouterFn | None:
    """Load optional self-hosted ONNX INT8 assistant router fail-safely."""
    path = settings.assistant_model_path.strip()
    if not path:
        return None
    try:
        return load_assistant_onnx_router(path)
    except (FileNotFoundError, RuntimeError, ValueError, OSError) as exc:
        logger.warning(
            "assistant_model_load_failed",
            extra={"reason": type(exc).__name__, "path": path},
        )
        return None


def build_usage_service(settings: Settings) -> UsageService | None:
    if not (settings.supabase_url and settings.supabase_service_role_key):
        return None
    return UsageService(
        SupabaseUsageStore(settings),
        daily_budget_usd=settings.llm_daily_budget_usd,
    )
