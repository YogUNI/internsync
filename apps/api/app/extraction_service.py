"""Extraction service: validate → cache → pipeline → persist (docs/10 3.8)."""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass
from typing import Any

from internsync_ai import pipeline
from internsync_ai.llm import LLMClient, UsageService
from internsync_ai.models import JobRequirements

from app.ai_gate import decide_gate, record_usage
from app.config import Settings
from app.db import SupabaseAdmin
from app.errors import ProblemError
from app.schemas.extraction import ExtractionRequest

REUSABLE_STATUSES = ("confirmed", "needs_review")


@dataclass(frozen=True)
class ExtractionOutcome:
    id: uuid.UUID
    status: str
    pipeline_version: str
    cost_usd: float
    latency_ms: int
    result: dict[str, Any]
    from_cache: bool


def normalize_source_text(request: ExtractionRequest) -> str:
    if request.source_type == "text":
        text = request.text.strip()
    else:
        text = (request.url or request.image_path or "").strip()

    if not text:
        raise ProblemError(
            422, "validation_error", "Validation error", "Teks/tautan kosong."
        )
    if request.doc_kind != "lowongan":
        raise ProblemError(
            422,
            "validation_error",
            "Validation error",
            "Hanya ekstraksi lowongan yang didukung saat ini.",
        )
    return text


def to_result_dict(requirements: JobRequirements) -> dict[str, Any]:
    return requirements.model_dump(mode="json")


class ExtractionService:
    def __init__(
        self,
        *,
        settings: Settings,
        admin: SupabaseAdmin | None = None,
        client: LLMClient | None = None,
        usage: UsageService | None = None,
        cache: bool = True,
    ) -> None:
        self._settings = settings
        self._admin = admin
        self._client = client
        self._usage = usage
        self._cache = cache

    async def create(
        self,
        request: ExtractionRequest,
        *,
        user_id: uuid.UUID | None,
        source_text: str | None = None,
        text_hash: str | None = None,
    ) -> ExtractionOutcome:
        """Guests pass `source_text`/`text_hash` so nothing is written to the DB."""
        from internsync_ai.preprocess.hash import text_hash as compute_text_hash

        started = time.perf_counter()
        text = source_text if source_text is not None else normalize_source_text(request)
        digest = text_hash or compute_text_hash(text)

        cached = await self._find_cached(digest, user_id) if self._cache else None
        if cached is not None:
            return ExtractionOutcome(
                id=uuid.UUID(str(cached["id"])),
                status=str(cached["status"]),
                pipeline_version=str(cached["pipeline_version"]),
                cost_usd=0.0,
                latency_ms=0,
                result=dict(cached.get("result") or {}),
                from_cache=True,
            )

        gate = await decide_gate(self._usage)
        client = self._client if gate.allowed else None

        try:
            outcome = await pipeline.run(text, client=client, budget_ok=gate.allowed)
        except Exception as exc:  # AI-layer failures map to documented codes
            raise _as_problem(exc) from exc

        cost = await self._record_calls(outcome.llm_results)
        latency_ms = int((time.perf_counter() - started) * 1000)
        result = to_result_dict(outcome.requirements)

        if self._admin is None or user_id is None:
            return ExtractionOutcome(
                id=uuid.UUID(int=0),
                status="needs_review",
                pipeline_version=pipeline.PIPELINE_VERSION,
                cost_usd=cost,
                latency_ms=latency_ms,
                result=result,
                from_cache=False,
            )

        rows = await self._admin.insert(
            "extractions",
            [
                {
                    "user_id": str(user_id),
                    "doc_kind": request.doc_kind,
                    "source_type": request.source_type,
                    "source_ref": request.url,
                    "text_hash": digest,
                    "status": "needs_review",
                    "pipeline_version": pipeline.PIPELINE_VERSION,
                    "result": result,
                    "cost_usd": cost,
                    "latency_ms": latency_ms,
                }
            ],
        )
        return ExtractionOutcome(
            id=uuid.UUID(str(rows[0]["id"])),
            status="needs_review",
            pipeline_version=pipeline.PIPELINE_VERSION,
            cost_usd=cost,
            latency_ms=latency_ms,
            result=result,
            from_cache=False,
        )

    async def fetch(
        self, extraction_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict[str, Any] | None:
        """Read one extraction **scoped to its owner** (docs/08 §4)."""
        if self._admin is None:
            return None
        return await self._admin.select_one(
            "extractions",
            params={"id": f"eq.{extraction_id}", "user_id": f"eq.{user_id}"},
        )

    async def _find_cached(
        self, text_hash: str, user_id: uuid.UUID | None
    ) -> dict[str, Any] | None:
        """Cache only within the same owner; never leak another user's text (docs/08)."""
        if self._admin is None or user_id is None:
            return None
        rows = await self._admin.select(
            "extractions",
            params={
                "text_hash": f"eq.{text_hash}",
                "user_id": f"eq.{user_id}",
                "status": f"in.({','.join(REUSABLE_STATUSES)})",
                "order": "created_at.desc",
            },
            limit=1,
        )
        return rows[0] if rows else None

    async def _record_calls(self, results: list[Any]) -> float:
        if not results:
            return 0.0
        return await record_usage(self._usage, results)


def _as_problem(exc: Exception) -> ProblemError:
    from app.ai_gate import problem_from_ai_error

    return problem_from_ai_error(exc)