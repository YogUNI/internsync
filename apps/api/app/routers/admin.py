"""Internal INTERNSYNC team admin router (`/v1/admin/*`, ADR 0019 / docs/21)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Query, Request

from app.admin_service import AdminService
from app.deps import AdminUser
from app.errors import ProblemError
from app.ratelimit import limiter
from app.schemas.admin import (
    AdminTeamRevokeRequest,
    AnnouncementCreateRequest,
    AnnouncementUpdateRequest,
    OpportunityBulkImportRequest,
    OpportunityCreateRequest,
    OpportunityDraftRequest,
    OpportunityLinkCheckRequest,
    OpportunityUpdateRequest,
)

router = APIRouter(prefix="/admin", tags=["admin"])


def _service(request: Request) -> AdminService:
    svc = getattr(request.app.state, "admin_service", None)
    if svc is None:
        raise ProblemError(
            503,
            "internal_error",
            "Service unavailable",
            "Layanan admin belum siap.",
        )
    return svc  # type: ignore[no-any-return]


@router.get("/overview")
@limiter.limit("120/minute")
async def admin_overview(request: Request, _admin: AdminUser) -> dict[str, Any]:
    """Aggregated Zero-PII KPIs, runtime health, activity funnel & adoption metrics."""
    return await _service(request).overview()


@router.get("/presence")
@limiter.limit("240/minute")
async def admin_live_presence(request: Request, _admin: AdminUser) -> dict[str, Any]:
    """Lightweight real-time online visitors & logged-in students (0 PII)."""
    return await _service(request).live_presence()


@router.get("/growth")
@limiter.limit("120/minute")
async def admin_growth_metrics(
    request: Request,
    _admin: AdminUser,
    months: int = Query(default=6, ge=3, le=12),
) -> dict[str, Any]:
    """Aggregated Zero-PII user growth, monthly report series, pipeline & demographics."""
    return await _service(request).growth_metrics(months=months)


@router.get("/opportunities")
@limiter.limit("120/minute")
async def admin_list_opportunities(
    request: Request,
    _admin: AdminUser,
    status: str = Query(default="all", pattern="^(all|active|expired|archived)$"),
    domain: str | None = Query(default=None),
    work_mode: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    return await _service(request).list_opportunities(
        status=status,
        domain=domain,
        work_mode=work_mode,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.post("/opportunities", status_code=201)
@limiter.limit("60/minute")
async def admin_create_opportunity(
    request: Request,
    payload: OpportunityCreateRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).create_opportunity(payload, actor_id=admin.user_id)


@router.post("/opportunities/draft-from-text")
@limiter.limit("30/hour")
async def admin_draft_opportunity_from_text(
    request: Request,
    payload: OpportunityDraftRequest,
    _admin: AdminUser,
) -> dict[str, Any]:
    """Stateless extraction helper to prefill curated opportunity form."""
    return await _service(request).draft_opportunity_from_text(payload)


@router.post("/opportunities/archive-expired")
@limiter.limit("30/minute")
async def admin_archive_expired_opportunities(
    request: Request,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).archive_expired_opportunities(
        actor_id=admin.user_id
    )


@router.post("/opportunities/check-links")
@limiter.limit("12/minute")
async def admin_check_opportunity_links(
    request: Request,
    payload: OpportunityLinkCheckRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    """SSRF-safe health check on active catalog `source_url` links."""
    return await _service(request).check_opportunity_links(
        payload, actor_id=admin.user_id
    )


@router.post("/opportunities/bulk-import")
@limiter.limit("20/hour")
async def admin_bulk_import_opportunities(
    request: Request,
    payload: OpportunityBulkImportRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    """Validate and bulk-insert up to 100 catalog rows with duplicate detection."""
    return await _service(request).bulk_import_opportunities(
        payload, actor_id=admin.user_id
    )


@router.patch("/opportunities/{opportunity_id}")
@limiter.limit("60/minute")
async def admin_update_opportunity(
    request: Request,
    opportunity_id: uuid.UUID,
    payload: OpportunityUpdateRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).update_opportunity(
        opportunity_id, payload, actor_id=admin.user_id
    )


@router.delete("/opportunities/{opportunity_id}")
@limiter.limit("30/minute")
async def admin_delete_opportunity(
    request: Request,
    opportunity_id: uuid.UUID,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).delete_opportunity(
        opportunity_id, actor_id=admin.user_id
    )


@router.get("/ai-telemetry")
@limiter.limit("120/minute")
async def admin_ai_telemetry(
    request: Request,
    _admin: AdminUser,
    days: int = Query(default=14, ge=1, le=90),
) -> dict[str, Any]:
    return await _service(request).ai_telemetry(days=days)


@router.get("/feedback")
@limiter.limit("120/minute")
async def admin_list_feedback(
    request: Request,
    _admin: AdminUser,
    target_type: str = Query(
        default="all", pattern="^(all|assistant|extraction|eligibility|practice)$"
    ),
    helpful: str = Query(default="all", pattern="^(all|true|false)$"),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    return await _service(request).list_feedback(
        target_type=target_type,
        helpful=helpful,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.get("/operations")
@limiter.limit("120/minute")
async def admin_operations(request: Request, _admin: AdminUser) -> dict[str, Any]:
    return await _service(request).operations()


@router.post("/operations/purge-cache")
@limiter.limit("30/minute")
async def admin_purge_cache(request: Request, admin: AdminUser) -> dict[str, Any]:
    return await _service(request).purge_expired_cache(actor_id=admin.user_id)


@router.post("/operations/retry-failed-reminders")
@limiter.limit("12/minute")
async def admin_retry_failed_reminders(
    request: Request, admin: AdminUser
) -> dict[str, Any]:
    return await _service(request).retry_failed_reminders(actor_id=admin.user_id)


@router.get("/announcements")
@limiter.limit("120/minute")
async def admin_list_announcements(
    request: Request, _admin: AdminUser
) -> dict[str, Any]:
    return await _service(request).list_announcements()


@router.post("/announcements", status_code=201)
@limiter.limit("60/minute")
async def admin_create_announcement(
    request: Request,
    payload: AnnouncementCreateRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).create_announcement(
        payload, actor_id=admin.user_id
    )


@router.patch("/announcements/{announcement_id}")
@limiter.limit("60/minute")
async def admin_update_announcement(
    request: Request,
    announcement_id: uuid.UUID,
    payload: AnnouncementUpdateRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).update_announcement(
        announcement_id, payload, actor_id=admin.user_id
    )


@router.delete("/announcements/{announcement_id}")
@limiter.limit("30/minute")
async def admin_delete_announcement(
    request: Request,
    announcement_id: uuid.UUID,
    admin: AdminUser,
) -> dict[str, Any]:
    return await _service(request).delete_announcement(
        announcement_id, actor_id=admin.user_id
    )


@router.get("/team")
@limiter.limit("60/minute")
async def admin_list_team(request: Request, admin: AdminUser) -> dict[str, Any]:
    """List ONLY active internal team admins (never returns student accounts)."""
    return await _service(request).list_team_admins(actor_id=admin.user_id)


@router.post("/team/revoke")
@limiter.limit("12/minute")
async def admin_revoke_team_member(
    request: Request,
    payload: AdminTeamRevokeRequest,
    admin: AdminUser,
) -> dict[str, Any]:
    """Revoke admin access from another team member (self-revoke blocked)."""
    return await _service(request).revoke_team_admin(
        payload, actor_id=admin.user_id
    )
