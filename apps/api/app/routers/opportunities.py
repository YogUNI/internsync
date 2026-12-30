"""Eksplor Magang discovery endpoint: GET /v1/opportunities (ADR 0016 / G2.2)."""

from __future__ import annotations

from typing import Annotated, cast

from fastapi import APIRouter, Query, Request

from app.deps import OptionalPrincipal
from app.errors import ProblemError
from app.opportunities_service import OpportunitiesService
from app.ratelimit import OPPORTUNITIES_LIMIT, limiter
from app.schemas.opportunities import OpportunitiesResponse

router = APIRouter(tags=["opportunities"])


def _service(request: Request) -> OpportunitiesService:
    svc = getattr(request.app.state, "opportunities_service", None)
    if svc is None or not callable(getattr(svc, "list_opportunities", None)):
        raise ProblemError(
            503,
            "internal_error",
            "Service unavailable",
            "Layanan Eksplor Magang belum siap.",
        )
    return cast("OpportunitiesService", svc)


@router.get(
    "/opportunities",
    response_model=OpportunitiesResponse,
    responses={
        200: {"description": "Daftar lowongan terurut deterministik + tautan Radar Sosmed"},
        429: {"description": "rate_limited"},
    },
)
@limiter.limit(OPPORTUNITIES_LIMIT)
async def list_opportunities(
    request: Request,
    principal: OptionalPrincipal,
    q: Annotated[str, Query(max_length=120, description="Kata kunci pencarian")] = "",
    domain: Annotated[str | None, Query(max_length=32)] = None,
    work_mode: Annotated[str | None, Query(max_length=32)] = None,
    source_type: Annotated[str | None, Query(max_length=32)] = None,
    include_live: Annotated[bool, Query()] = True,
    limit: Annotated[int, Query(ge=1, le=50)] = 24,
) -> OpportunitiesResponse:
    """Return curated/community/live opportunities ranked deterministically against user profile."""
    svc = _service(request)
    user_id = None if principal.is_guest else principal.user_id
    return await svc.list_opportunities(
        user_id=user_id,
        query=q,
        domain=domain,
        work_mode=work_mode,
        source_type=source_type,
        include_live=include_live,
        limit=limit,
    )
