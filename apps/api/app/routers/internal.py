"""Internal cron endpoints (docs/05 §6): POST /internal/cron/reminders."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, Request

from app.errors import ProblemError
from app.routers.internal_auth import require_cron_secret

router = APIRouter(prefix="/internal", tags=["ops"])


@router.post(
    "/cron/reminders",
    responses={
        200: {"description": "Ringkasan pengiriman"},
        401: {"description": "unauthorized (x-cron-secret)"},
        503: {"description": "email belum dikonfigurasi"},
    },
)
async def run_reminders(
    request: Request,
    _: None = Depends(require_cron_secret),
) -> dict[str, Any]:
    service: Any = getattr(request.app.state, "reminder_service", None)
    if service is None:
        raise ProblemError(
            503,
            "internal_error",
            "Email belum dikonfigurasi",
            "Layanan email belum siap.",
        )
    result = await service.run(today=datetime.now(UTC).date())
    return {"sent": result.sent, "failed": result.failed, "skipped": result.skipped}