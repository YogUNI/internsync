"""Plan endpoint: POST /v1/postings/{id}/plan (docs/05 §3)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Request

from app.deps import CurrentUser
from app.errors import ProblemError
from app.ratelimit import PLAN_LIMIT, limiter
from app.schemas.plan import PlanOut, PlanRequest

router = APIRouter(tags=["plan"])


def _service(request: Request) -> Any:
    service = getattr(request.app.state, "plan_service", None)
    if service is None or not callable(getattr(service, "build", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
    return service


@router.post(
    "/postings/{posting_id}/plan",
    response_model=PlanOut,
    responses={
        200: {"description": "Peta persiapan tersimpan"},
        401: {"description": "unauthorized (tamu harus masuk)"},
        404: {"description": "not_found (lowongan/panduan bukan milik pengguna)"},
        422: {"description": "validation_error"},
        429: {"description": "rate_limited"},
        503: {"description": "internal_error"},
    },
)
@limiter.limit(PLAN_LIMIT)
async def build_plan(
    posting_id: uuid.UUID,
    request: Request,
    principal: CurrentUser,
    payload: PlanRequest | None = None,
) -> PlanOut:
    if principal.is_guest:
        raise ProblemError(
            401, "unauthorized", "Unauthorized", "Masuk dulu untuk menyusun peta."
        )
    if principal.user_id is None:  # pragma: no cover - guarded by the dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")

    body = payload or PlanRequest()
    service = _service(request)
    result: dict[str, Any] = await service.build(
        posting_id,
        principal.user_id,
        job_type=body.job_type,
        guide_extraction_id=body.guide_extraction_id,
        guide_step_indexes=body.guide_step_indexes,
        regenerate=body.regenerate,
    )
    return PlanOut.model_validate(result)