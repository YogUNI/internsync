"""Lightweight Zero-PII presence heartbeat & leave endpoints (docs/24, ADR 0019)."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.config import get_settings
from app.db import SupabaseAdmin, SupabaseError
from app.deps import Principal, decode_supabase_token
from app.errors import ProblemError
from app.ratelimit import limiter

router = APIRouter(prefix="/presence", tags=["presence"])

WIB_TZ = timezone(timedelta(hours=7))

_EXACT_PREFIX_ROUTES: tuple[tuple[str, str], ...] = (
    ("/masuk", "/masuk"),
    ("/mulai", "/mulai"),
    ("/beranda", "/beranda"),
    ("/bedah", "/bedah"),
    ("/hasil", "/hasil"),
    ("/lowongan", "/lowongan"),
    ("/kelayakan", "/kelayakan"),
    ("/peta", "/peta"),
    ("/papan", "/papan"),
    ("/portofolio", "/portofolio"),
    ("/latihan", "/latihan"),
    ("/akun", "/akun"),
    ("/privasi", "/privasi"),
)


def normalize_route_group(raw_route: str | None) -> str | None:
    """Normalize a pathname onto a strict Zero-PII whitelist.

    Returns `None` for `/admin*` paths so internal team visits are never counted
    as student traffic. Dynamic UUIDs and portfolio slugs are stripped completely.
    """
    cleaned = (raw_route or "/").strip().split("?", 1)[0].split("#", 1)[0].lower()
    if not cleaned or cleaned == "/":
        return "/"
    if not cleaned.startswith("/"):
        cleaned = f"/{cleaned}"
    cleaned = cleaned.rstrip("/") or "/"

    if cleaned == "/admin" or cleaned.startswith("/admin/"):
        return None
    if cleaned == "/p" or cleaned.startswith("/p/"):
        return "/p/[slug]"

    for prefix, bucket in _EXACT_PREFIX_ROUTES:
        if cleaned == prefix or cleaned.startswith(f"{prefix}/"):
            return bucket

    return "lainnya"


def hash_session_key(session_id: str) -> str:
    """One-way SHA-256 hash of ephemeral browser tab session UUID."""
    return hashlib.sha256(f"sess:{session_id.strip()}".encode()).hexdigest()[:32]


def daily_actor_fingerprint(user_id: uuid.UUID, *, now: datetime | None = None) -> str:
    """Daily rotating non-reversible hash for multi-tab logged-in deduplication."""
    ref = (now or datetime.now(WIB_TZ)).astimezone(WIB_TZ)
    day_key = ref.strftime("%Y-%m-%d")
    return hashlib.sha256(f"presence:{day_key}:{user_id}".encode()).hexdigest()[:24]


class PresenceHeartbeatRequest(BaseModel):
    session_id: str = Field(min_length=8, max_length=128)
    route: str = Field(default="/", max_length=200)


class PresenceLeaveRequest(BaseModel):
    session_id: str = Field(min_length=8, max_length=128)


async def _resolve_soft_principal(request: Request) -> Principal:
    """Best-effort JWT check: valid user -> user, missing/expired -> guest (never 401)."""
    auth = request.headers.get("authorization") or ""
    if not auth.lower().startswith("bearer "):
        return Principal(kind="guest")
    token = auth.split(" ", 1)[1].strip()
    if not token:
        return Principal(kind="guest")
    settings = getattr(request.app.state, "settings", None) or get_settings()
    try:
        claims = await decode_supabase_token(token, settings)
    except ProblemError:
        return Principal(kind="guest")
    subject = claims.get("sub")
    if not subject:
        return Principal(kind="guest")
    try:
        uid = uuid.UUID(str(subject))
    except ValueError:
        return Principal(kind="guest")
    return Principal(
        kind="user",
        user_id=uid,
        email=str(claims.get("email", "")),
        claims=claims,
    )


@router.post("/heartbeat")
@limiter.limit("60/minute")
async def presence_heartbeat(
    request: Request,
    payload: PresenceHeartbeatRequest,
) -> dict[str, Any]:
    """Record a lightweight Zero-PII presence ping for active visitors/students."""
    route_group = normalize_route_group(payload.route)
    if route_group is None:
        return {"ok": True, "ignored": True}

    principal = await _resolve_soft_principal(request)
    if principal.is_admin:
        return {"ok": True, "ignored": True}

    admin_db: SupabaseAdmin | None = getattr(request.app.state, "admin", None)
    if admin_db is None:
        return {"ok": False, "ignored": False}

    is_auth = principal.kind == "user" and principal.user_id is not None
    actor_fp = (
        daily_actor_fingerprint(principal.user_id)
        if is_auth and principal.user_id is not None
        else None
    )
    sess_key = hash_session_key(payload.session_id)

    try:
        await admin_db.rpc(
            "upsert_active_presence",
            {
                "p_session_key": sess_key,
                "p_actor_fingerprint": actor_fp,
                "p_is_authenticated": is_auth,
                "p_route_group": route_group,
            },
        )
    except SupabaseError:
        return {"ok": False, "ignored": False}

    return {"ok": True, "ignored": False, "route_group": route_group}


@router.post("/leave")
@limiter.limit("60/minute")
async def presence_leave(request: Request) -> dict[str, Any]:
    """Remove an ephemeral presence session on tab close (`navigator.sendBeacon`)."""
    raw_bytes = await request.body()
    if not raw_bytes or len(raw_bytes) > 1024:
        return {"ok": False}

    try:
        data = json.loads(raw_bytes.decode("utf-8"))
        parsed = PresenceLeaveRequest.model_validate(data)
    except (UnicodeDecodeError, ValueError):
        return {"ok": False}

    admin_db: SupabaseAdmin | None = getattr(request.app.state, "admin", None)
    if admin_db is None:
        return {"ok": False}

    try:
        await admin_db.rpc(
            "delete_active_presence",
            {"p_session_key": hash_session_key(parsed.session_id)},
        )
    except SupabaseError:
        return {"ok": False}

    return {"ok": True}
