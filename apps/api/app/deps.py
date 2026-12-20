"""Shared FastAPI dependencies: auth (JWT/JWKS) and rate-limit keys (docs/05 §1)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal

import httpx
import jwt
from fastapi import Depends, Header, Request
from jwt import PyJWKClient

from app.config import Settings, get_settings
from app.errors import ProblemError


@dataclass(frozen=True)
class Principal:
    """Who is calling: a signed-in user or an anonymous guest."""

    kind: Literal["user", "guest"]
    user_id: uuid.UUID | None = None
    email: str = ""
    claims: dict[str, Any] = field(default_factory=dict)

    @property
    def is_guest(self) -> bool:
        return self.kind == "guest"


def client_ip(request: Request) -> str:
    """Best-effort client IP; never trusts client-supplied headers alone."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_key(request: Request) -> str:
    """Guests are limited per IP, signed-in users per user id (docs/05 §1)."""
    principal = getattr(request.state, "principal", None)
    if isinstance(principal, Principal) and principal.kind == "user":
        return f"user:{principal.user_id}"
    return f"ip:{client_ip(request)}"


async def _verify_with_jwks(token: str, settings: Settings) -> dict[str, Any]:
    url = settings.supabase_jwks_url
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            response = await http.get(url)
            response.raise_for_status()
            jwks: Any = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Kunci tidak tersedia.") from exc

    key_client = PyJWKClient(url, cache_keys=True, lifespan=300)
    key_client.fetch_data = lambda: jwks  # type: ignore[method-assign]
    try:
        signing_key = key_client.get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
        )
    except jwt.PyJWTError as exc:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak valid.") from exc


def _decode_with_secret(token: str, secret: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, secret, algorithms=["HS256"], audience="authenticated")
    except jwt.PyJWTError as exc:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak valid.") from exc


async def decode_supabase_token(token: str, settings: Settings) -> dict[str, Any]:
    """Verify a Supabase access token (JWKS ES256 first, HS256 secret as fallback)."""
    if settings.supabase_jwks_url:
        return await _verify_with_jwks(token, settings)
    if settings.supabase_jwt_secret:
        return _decode_with_secret(token, settings.supabase_jwt_secret)
    raise ProblemError(503, "internal_error", "Service unavailable", "Auth belum dikonfigurasi.")


async def _resolve_principal(
    request: Request, token: str, active: Settings
) -> Principal:
    """Guest ticket (HS256) or Supabase JWT (JWKS, then HS256 secret)."""
    if token.count(".") == 2 and active.guest_ticket_secret:
        claims = _guest_claims(token, active)
        if claims is not None and claims.get("aud") == "guest-extraction":
            principal = Principal(kind="guest", claims=claims)
            request.state.principal = principal
            return principal

    claims = await decode_supabase_token(token, active)
    subject = claims.get("sub")
    if not subject:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")
    principal = Principal(
        kind="user",
        user_id=uuid.UUID(str(subject)),
        email=str(claims.get("email", "")),
        claims=claims,
    )
    request.state.principal = principal
    return principal


async def current_user(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
    settings: Annotated[Settings | None, Depends(get_settings)] = None,
) -> Principal:
    """`Authorization: Bearer <supabase jwt>` or guest ticket; else 401 (docs/05 §1)."""
    active = settings if settings is not None else get_settings()
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak ada.")
    token = authorization.split(" ", 1)[1].strip()
    return await _resolve_principal(request, token, active)


async def optional_current_user(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
    settings: Annotated[Settings | None, Depends(get_settings)] = None,
) -> Principal:
    """No Authorization header → anonymous guest (docs/05 §2).

    A malformed or expired Bearer still fails with 401 instead of silently
    downgrading to guest.
    """
    active = settings if settings is not None else get_settings()
    if not authorization:
        principal = Principal(kind="guest")
        request.state.principal = principal
        return principal
    return await current_user(request, authorization, active)


def _guest_claims(token: str, settings: Settings) -> dict[str, Any] | None:
    try:
        return jwt.decode(
            token,
            settings.guest_ticket_secret,
            algorithms=["HS256"],
            audience="guest-extraction",
        )
    except jwt.PyJWTError:
        return None


CurrentUser = Annotated[Principal, Depends(current_user)]
OptionalPrincipal = Annotated[Principal, Depends(optional_current_user)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
