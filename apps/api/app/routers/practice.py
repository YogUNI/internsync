"""Practice Room endpoints: /v1/practice/sessions* (docs/05 §5, Fase 8.1)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Header, Request
from fastapi.responses import StreamingResponse

from app.deps import CurrentUser
from app.errors import ProblemError
from app.idempotency import IdempotencyStore, request_fingerprint
from app.ratelimit import (
    PRACTICE_FINISH_LIMIT,
    PRACTICE_SESSION_LIMIT,
    PRACTICE_TURN_LIMIT,
    limiter,
)
from app.schemas.practice import (
    CreatePracticeSessionOut,
    CreatePracticeSessionRequest,
    FinishPracticeSessionOut,
    PracticeTurnRequest,
)

router = APIRouter(prefix="/practice", tags=["practice"])


def _service(request: Request) -> Any:
    service = getattr(request.app.state, "practice_service", None)
    if service is None or not callable(getattr(service, "create_session", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
    return service


def _require_user_id(principal: CurrentUser) -> uuid.UUID:
    if principal.is_guest:
        raise ProblemError(
            401, "unauthorized", "Unauthorized", "Masuk dulu untuk memulai Ruang Latihan."
        )
    if principal.user_id is None:  # pragma: no cover - guarded by dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")
    return principal.user_id


@router.post(
    "/sessions",
    response_model=CreatePracticeSessionOut,
    responses={
        200: {"description": "Sesi latihan dimulai"},
        401: {"description": "unauthorized (tamu harus masuk)"},
        404: {"description": "not_found (lowongan bukan milik pengguna)"},
        409: {"description": "conflict (Idempotency-Key beda isi)"},
        422: {"description": "validation_error"},
        429: {"description": "rate_limited (maks 10 sesi/hari)"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(PRACTICE_SESSION_LIMIT)
async def create_practice_session(
    request: Request,
    principal: CurrentUser,
    payload: CreatePracticeSessionRequest | None = None,
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> CreatePracticeSessionOut:
    user_id = _require_user_id(principal)
    body = payload or CreatePracticeSessionRequest()
    store = getattr(request.app.state, "idempotency_store", None)
    fingerprint = request_fingerprint(body.model_dump(mode="json"))
    scope = f"user:{user_id}"
    if isinstance(store, IdempotencyStore):
        cached = store.lookup(
            scope=scope,
            endpoint="POST:/v1/practice/sessions",
            key=idempotency_key,
            fingerprint=fingerprint,
        )
        if cached is not None:
            return CreatePracticeSessionOut.model_validate(cached[0])

    service = _service(request)
    result: dict[str, Any] = await service.create_session(
        user_id,
        scenario=body.scenario,
        style=body.style,
        posting_id=body.posting_id,
        store_transcript=body.store_transcript,
    )
    out = CreatePracticeSessionOut.model_validate(result)
    if isinstance(store, IdempotencyStore):
        store.save(
            scope=scope,
            endpoint="POST:/v1/practice/sessions",
            key=idempotency_key,
            fingerprint=fingerprint,
            payload=out.model_dump(mode="json"),
        )
    return out


@router.post(
    "/sessions/{session_id}/turns",
    responses={
        200: {
            "description": "Aliran SSE pertanyaan penguji berikutnya (event: token & done)",
            "content": {"text/event-stream": {}},
        },
        401: {"description": "unauthorized"},
        404: {"description": "not_found"},
        409: {"description": "conflict (sesi sudah selesai)"},
        422: {"description": "validation_error"},
        429: {"description": "rate_limited"},
        503: {"description": "budget_exhausted / internal_error"},
    },
)
@limiter.limit(PRACTICE_TURN_LIMIT)
async def create_practice_turn(
    session_id: uuid.UUID,
    request: Request,
    principal: CurrentUser,
    payload: PracticeTurnRequest,
) -> StreamingResponse:
    user_id = _require_user_id(principal)
    service = _service(request)
    stream = await service.prepare_turn(
        session_id,
        user_id,
        transcript=payload.transcript,
        metrics=payload.metrics,
    )
    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/sessions/{session_id}/finish",
    response_model=FinishPracticeSessionOut,
    responses={
        200: {"description": "Rangkuman struktur dan metrik penyampaian sesi"},
        401: {"description": "unauthorized"},
        404: {"description": "not_found"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(PRACTICE_FINISH_LIMIT)
async def finish_practice_session(
    session_id: uuid.UUID,
    request: Request,
    principal: CurrentUser,
) -> FinishPracticeSessionOut:
    user_id = _require_user_id(principal)
    service = _service(request)
    result: dict[str, Any] = await service.finish_session(session_id, user_id)
    return FinishPracticeSessionOut.model_validate(result)
