"""Conversational Assistant SSE endpoint: POST /v1/assistant/chat (MAT-23)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.deps import CurrentUser
from app.errors import ProblemError
from app.ratelimit import ASSISTANT_CHAT_LIMIT, limiter
from app.schemas.assistant import AssistantChatRequest

router = APIRouter(prefix="/assistant", tags=["assistant"])


def _service(request: Request) -> Any:
    service = getattr(request.app.state, "assistant_service", None)
    if service is None or not callable(getattr(service, "stream_chat", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Asisten belum siap.")
    return service


@router.post(
    "/chat",
    responses={
        200: {
            "description": (
                "Aliran SSE konsultasi Asisten INTERNSYNC "
                "(event: thinking, sources, token, suggested_actions, done)"
            ),
            "content": {"text/event-stream": {}},
        },
        401: {"description": "unauthorized"},
        422: {"description": "validation_error"},
        429: {"description": "rate_limited (maks 30/jam)"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(ASSISTANT_CHAT_LIMIT)
async def chat_with_assistant(
    request: Request,
    principal: CurrentUser,
    payload: AssistantChatRequest,
) -> StreamingResponse:
    """Stream grounded internship consultation without ever sending user profile DB data."""
    if principal.is_guest or principal.user_id is None:
        raise ProblemError(
            401,
            "unauthorized",
            "Unauthorized",
            "Masuk dulu untuk memakai Asisten INTERNSYNC.",
        )
    service = _service(request)
    history = [turn.model_dump() for turn in payload.history]
    stream = service.stream_chat(
        message=payload.message,
        history=history,
        active_route=payload.active_route,
    )
    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
