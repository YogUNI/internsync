"""Extraction service: validate → cache → pipeline → persist (docs/10 3.8)."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import time
import uuid
from dataclasses import dataclass
from typing import Any

from internsync_ai import pipeline
from internsync_ai.guide import extract_guide
from internsync_ai.llm import LLMClient, UsageService
from internsync_ai.llm import errors as llm_errors
from internsync_ai.models import JobRequirements
from internsync_ai.preprocess.fetch_url import FetchError, fetch_url
from internsync_ai.tier3_llm.extract_image import extract_from_image

from app.ai_gate import decide_gate, record_usage
from app.config import Settings
from app.db import SupabaseAdmin
from app.errors import ProblemError
from app.schemas.extraction import MAX_IMAGE_BYTES, MAX_TEXT_CHARS, ExtractionRequest

REUSABLE_STATUSES = ("confirmed", "needs_review")
GUIDE_PIPELINE_VERSION = "0.1.0-guide"


@dataclass(frozen=True)
class ExtractionOutcome:
    id: uuid.UUID
    status: str
    pipeline_version: str
    cost_usd: float
    latency_ms: int
    result: dict[str, Any]
    from_cache: bool
    degraded: bool = False
    extracted_text: str | None = None


def normalize_source_text(request: ExtractionRequest) -> str:
    if request.source_type == "text":
        text = request.text.strip()
    else:
        text = (request.url or request.image_path or "").strip()

    if not text:
        raise ProblemError(
            422, "validation_error", "Validation error", "Teks/tautan kosong."
        )
    return text


def _matches_image_magic(decoded: bytes, mime: str) -> bool:
    """Verify binary header magic bytes match the declared raster image MIME type (M-02)."""
    if mime == "image/png":
        return decoded.startswith(b"\x89PNG\r\n\x1a\n")
    if mime == "image/jpeg":
        return decoded.startswith(b"\xff\xd8\xff")
    if mime == "image/webp":
        return len(decoded) >= 12 and decoded[:4] == b"RIFF" and decoded[8:12] == b"WEBP"
    return False


def validate_image_payload(request: ExtractionRequest) -> tuple[str, str, str]:
    """Validate base64 poster payload (≤ 5 MB, png/jpeg/webp + magic bytes)."""
    raw_b64 = (request.image_base64 or "").strip()
    mime = request.image_mime
    if not raw_b64 or not mime:
        raise ProblemError(
            422,
            "validation_error",
            "Validation error",
            "Poster dan tipe gambar (PNG/JPG/WebP) wajib diisi.",
        )
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1].strip()
    try:
        decoded = base64.b64decode(raw_b64, validate=True)
    except ValueError as exc:
        raise ProblemError(
            422, "validation_error", "Validation error", "Data poster tidak valid."
        ) from exc
    if not decoded:
        raise ProblemError(
            422, "validation_error", "Validation error", "Poster kosong."
        )
    if len(decoded) > MAX_IMAGE_BYTES:
        raise ProblemError(
            413,
            "payload_too_large",
            "Payload too large",
            "Ukuran poster melebihi batas 5 MB.",
        )
    if not _matches_image_magic(decoded, mime):
        raise ProblemError(
            422,
            "validation_error",
            "Validation error",
            "Isi berkas poster tidak cocok dengan tipe gambar (PNG/JPG/WebP).",
        )
    digest = hashlib.sha256(decoded).hexdigest()
    return raw_b64, mime, digest


async def resolve_source_text(request: ExtractionRequest) -> str:
    """Resolve raw input into posting text (fetches public URL via SSRF-guarded fetch_url)."""
    raw = normalize_source_text(request)
    if request.source_type != "url":
        return raw
    try:
        fetched = await asyncio.to_thread(fetch_url, raw)
    except FetchError as exc:
        raise ProblemError(
            422,
            "link_unreadable",
            "Tautan tidak bisa dibaca",
            "Lowongan di tautan ini tidak bisa dibuka otomatis. "
            "Salin lalu tempel teksnya saja, ya.",
        ) from exc
    return fetched[:MAX_TEXT_CHARS]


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
        ner: pipeline.Tier2Fn | None = None,
        cache: bool = True,
    ) -> None:
        self._settings = settings
        self._admin = admin
        self._client = client
        self._usage = usage
        self._ner = ner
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
        image_b64 = ""
        image_mime = ""
        text = ""
        if request.source_type == "image":
            image_b64, image_mime, image_digest = validate_image_payload(request)
            digest = text_hash or image_digest
        else:
            text = source_text if source_text is not None else await resolve_source_text(request)
            digest = text_hash or compute_text_hash(text)
        doc_kind = request.doc_kind

        ephemeral_text = text if request.source_type == "url" else None

        cached = (
            await self._find_cached(digest, user_id, doc_kind) if self._cache else None
        )
        if cached is not None:
            return ExtractionOutcome(
                id=uuid.UUID(str(cached["id"])),
                status=str(cached["status"]),
                pipeline_version=str(cached["pipeline_version"]),
                cost_usd=0.0,
                latency_ms=0,
                result=dict(cached.get("result") or {}),
                from_cache=True,
                extracted_text=ephemeral_text,
            )

        gate = await decide_gate(self._usage)
        client = self._client if gate.allowed else None

        try:
            if request.source_type == "image":
                if not gate.allowed:
                    raise ProblemError(
                        503,
                        "budget_exhausted",
                        "Budget exhausted",
                        "Kuota pembacaan poster harian sedang penuh. Kamu bisa mengisi manual.",
                    )
                if client is None:
                    raise ProblemError(
                        502,
                        "llm_unavailable",
                        "LLM unavailable",
                        "Pembacaan poster otomatis sedang tidak tersedia. "
                        "Kamu bisa mengisi manual.",
                    )
                img_out = await extract_from_image(
                    client,
                    image_b64,
                    image_mime,
                    model=self._settings.llm_model_extract or None,
                )
                result = to_result_dict(img_out.requirements)
                llm_results = img_out.results
                pipeline_version = img_out.pipeline_version
            elif doc_kind == "panduan":
                result, llm_results, pipeline_version = await self._run_guide(
                    text, client
                )
            else:
                outcome = await pipeline.run(
                    text,
                    client=client,
                    budget_ok=gate.allowed,
                    model=self._settings.llm_model_extract or None,
                    ner=self._ner,
                )
                result = to_result_dict(outcome.requirements)
                llm_results = outcome.llm_results
                pipeline_version = outcome.pipeline_version
        except ProblemError:
            raise
        except llm_errors.LLMError as exc:  # AI-layer failures map to documented codes
            raise _as_problem(exc) from exc

        usage_kind = "guide" if doc_kind == "panduan" else "extract"
        cost = await self._record_calls(llm_results, kind=usage_kind)
        latency_ms = int((time.perf_counter() - started) * 1000)
        degraded = not gate.allowed

        if self._admin is None or user_id is None or not request.save:
            return ExtractionOutcome(
                id=uuid.UUID(int=0),
                status="needs_review",
                pipeline_version=pipeline_version,
                cost_usd=cost,
                latency_ms=latency_ms,
                result=result,
                from_cache=False,
                degraded=degraded,
                extracted_text=ephemeral_text,
            )

        rows = await self._admin.insert(
            "extractions",
            [
                {
                    "user_id": str(user_id),
                    "doc_kind": doc_kind,
                    "source_type": request.source_type,
                    "source_ref": request.url,
                    "text_hash": digest,
                    "status": "needs_review",
                    "pipeline_version": pipeline_version,
                    "result": result,
                    "cost_usd": cost,
                    "latency_ms": latency_ms,
                }
            ],
        )
        return ExtractionOutcome(
            id=uuid.UUID(str(rows[0]["id"])),
            status="needs_review",
            pipeline_version=pipeline_version,
            cost_usd=cost,
            latency_ms=latency_ms,
            result=result,
            from_cache=False,
            degraded=degraded,
            extracted_text=ephemeral_text,
        )

    async def _run_guide(
        self, text: str, client: LLMClient | None
    ) -> tuple[dict[str, Any], list[Any], str]:
        """Guides are Tier 3 only: without the reader there is nothing to show."""
        if client is None:
            raise ProblemError(
                502,
                "llm_unavailable",
                "LLM unavailable",
                "Panduan hanya bisa dibaca dengan AI. Coba lagi nanti, atau salin "
                "langkahnya sebagai tugas sendiri.",
            )
        model = self._settings.llm_model_extract or None
        guide_result = await extract_guide(client, text, model=model)
        return (
            guide_result.guide.model_dump(mode="json"),
            guide_result.results,
            GUIDE_PIPELINE_VERSION,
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

    async def fetch_posting_id(
        self, extraction_id: uuid.UUID, user_id: uuid.UUID
    ) -> uuid.UUID | None:
        """Return the latest `postings.id` linked to a confirmed extraction."""
        if self._admin is None:
            return None
        rows = await self._admin.select(
            "postings",
            params={
                "select": "id",
                "extraction_id": f"eq.{extraction_id}",
                "user_id": f"eq.{user_id}",
                "order": "confirmed_at.desc",
            },
            limit=1,
        )
        if not rows or not rows[0].get("id"):
            return None
        return uuid.UUID(str(rows[0]["id"]))

    async def _find_cached(
        self, text_hash: str, user_id: uuid.UUID | None, doc_kind: str = "lowongan"
    ) -> dict[str, Any] | None:
        """Cache only within the same owner and document kind (docs/08)."""
        if self._admin is None or user_id is None:
            return None
        rows = await self._admin.select(
            "extractions",
            params={
                "text_hash": f"eq.{text_hash}",
                "user_id": f"eq.{user_id}",
                "doc_kind": f"eq.{doc_kind}",
                "status": f"in.({','.join(REUSABLE_STATUSES)})",
                "order": "created_at.desc",
            },
            limit=1,
        )
        return rows[0] if rows else None

    async def _record_calls(
        self, results: list[Any], *, kind: str = "extract"
    ) -> float:
        if not results:
            return 0.0
        return await record_usage(self._usage, results, kind=kind)


def _as_problem(exc: Exception) -> ProblemError:
    from app.ai_gate import problem_from_ai_error

    return problem_from_ai_error(exc)