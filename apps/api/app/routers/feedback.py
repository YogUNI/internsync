"""User feedback endpoint: POST /v1/feedback (docs/01 F8, docs/04 §2)."""

from __future__ import annotations

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from app.deps import CurrentUser
from app.errors import ProblemError
from app.ratelimit import FEEDBACK_LIMIT, limiter

router = APIRouter(tags=["feedback"])


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_type: Literal["extraction", "eligibility", "practice", "assistant"]
    target_id: uuid.UUID
    helpful: bool
    note: str | None = Field(default=None, max_length=500)


class FeedbackResponse(BaseModel):
    id: uuid.UUID
    saved: bool = True


@router.post(
    "/feedback",
    status_code=201,
    response_model=FeedbackResponse,
    responses={
        201: {"description": "Masukan tersimpan"},
        401: {"description": "unauthorized"},
        422: {"description": "validation_error"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(FEEDBACK_LIMIT)
async def submit_feedback(
    request: Request,
    response: Response,
    payload: FeedbackRequest,
    principal: CurrentUser,
) -> FeedbackResponse:
    """Record helpfulness feedback for extraction, eligibility, practice, or assistant."""
    del response
    if principal.is_guest or principal.user_id is None:
        raise ProblemError(
            401,
            "unauthorized",
            "Unauthorized",
            "Masuk dulu untuk mengirim masukan.",
        )

    admin: Any = getattr(request.app.state, "admin", None)
    if admin is None:
        raise ProblemError(
            503,
            "internal_error",
            "Service unavailable",
            "Penyimpanan belum siap.",
        )

    cleaned_note = payload.note.strip() if payload.note else None
    rows = await admin.insert(
        "feedback",
        [
            {
                "user_id": str(principal.user_id),
                "target_type": payload.target_type,
                "target_id": str(payload.target_id),
                "helpful": payload.helpful,
                "note": cleaned_note or None,
            }
        ],
    )
    created_id = uuid.UUID(str(rows[0]["id"])) if rows and rows[0].get("id") else uuid.uuid4()
    return FeedbackResponse(id=created_id, saved=True)
