"""Eligibility endpoint: POST /v1/postings/{id}/eligibility (docs/05 §3)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Request

from app.deps import CurrentUser
from app.errors import ProblemError
from app.ratelimit import ELIGIBILITY_LIMIT, limiter
from app.schemas.eligibility import EligibilityRunOut

router = APIRouter(tags=["eligibility"])


def _service(request: Request) -> Any:
    service = getattr(request.app.state, "eligibility_service", None)
    if service is None or not callable(getattr(service, "run", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
    return service


@router.post(
    "/postings/{posting_id}/eligibility",
    response_model=EligibilityRunOut,
    responses={
        200: {"description": "Hasil kelayakan deterministik tersimpan"},
        401: {"description": "unauthorized (tamu harus masuk)"},
        404: {"description": "not_found (bukan milik pengguna)"},
        422: {"description": "validation_error (syarat lowongan rusak)"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(ELIGIBILITY_LIMIT)
async def run_eligibility(
    posting_id: uuid.UUID,
    request: Request,
    principal: CurrentUser,
) -> EligibilityRunOut:
    if principal.is_guest:
        raise ProblemError(
            401, "unauthorized", "Unauthorized", "Masuk dulu untuk memeriksa kelayakan."
        )
    if principal.user_id is None:  # pragma: no cover - guarded by the dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")

    service = _service(request)
    payload: dict[str, Any] = await service.run(posting_id, principal.user_id)
    return EligibilityRunOut.model_validate(payload)