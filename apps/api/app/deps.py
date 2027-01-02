"""Shared FastAPI dependencies: auth (JWT/JWKS) and rate-limit keys (docs/05 §1)."""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal

import httpx
import jwt
from fastapi import Depends, Header, Request
from jwt import PyJWKSet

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

    @property
    def is_admin(self) -> bool:
        """True only when verified JWT has server-managed app_metadata.role == 'admin'."""
        if self.kind != "user":
            return False
        app_meta = self.claims.get("app_metadata")
        return isinstance(app_meta, dict) and app_meta.get("role") == "admin"


JWKS_CACHE_TTL_SECONDS = 300.0
_jwks_cache: dict[str, tuple[float, PyJWKSet]] = {}


def clear_jwks_cache() -> None:
    """Clear cached JWKS sets (used in tests and key-rotation recovery)."""
    _jwks_cache.clear()


def client_ip(request: Request) -> str:
    """Best-effort client IP; never trusts spoofable X-Forwarded-For directly.

    In production behind a reverse proxy, either configure `FORWARDED_ALLOW_IPS`
    for uvicorn `--proxy-headers` (which rewrites `request.client.host`), or set
    `TRUSTED_PROXY_HEADER` (e.g. `Fly-Client-IP`) explicitly.
    """
    settings = getattr(request.app.state, "settings", None)
    trusted_header = getattr(settings, "trusted_proxy_header", "") if settings else ""
    if trusted_header:
        header_val = request.headers.get(trusted_header, "").strip()
        if header_val:
            return header_val.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_key(request: Request) -> str:
    """Guests are limited per IP, signed-in users per user id (docs/05 §1)."""
    principal = getattr(request.state, "principal", None)
    if isinstance(principal, Principal) and principal.kind == "user":
        return f"user:{principal.user_id}"
    return f"ip:{client_ip(request)}"


async def _fetch_jwk_set(url: str, *, force_refresh: bool = False) -> PyJWKSet:
    now = time.monotonic()
    cached = _jwks_cache.get(url)
    if not force_refresh and cached is not None and cached[0] > now:
        return cached[1]

    try:
        async with httpx.AsyncClient(timeout=10) as http:
            response = await http.get(url)
            response.raise_for_status()
            jwks_data: Any = response.json()
        jwk_set = PyJWKSet.from_dict(jwks_data)
    except (httpx.HTTPError, ValueError, jwt.PyJWTError) as exc:
        if cached is not None:
            return cached[1]
        raise ProblemError(401, "unauthorized", "Unauthorized", "Kunci tidak tersedia.") from exc

    _jwks_cache[url] = (now + JWKS_CACHE_TTL_SECONDS, jwk_set)
    return jwk_set


async def _verify_with_jwks(token: str, settings: Settings) -> dict[str, Any]:
    url = settings.supabase_jwks_url
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak valid.") from exc

    kid = header.get("kid")
    jwk_set = await _fetch_jwk_set(url)
    signing_key = jwk_set[kid] if kid and kid in {k.key_id for k in jwk_set.keys} else None

    # If the token carries an unseen `kid`, force-refresh JWKS once to handle rotation.
    if signing_key is None and kid:
        jwk_set = await _fetch_jwk_set(url, force_refresh=True)
        signing_key = jwk_set[kid] if kid in {k.key_id for k in jwk_set.keys} else None

    if signing_key is None:
        if len(jwk_set.keys) == 1 and not kid:
            signing_key = jwk_set.keys[0]
        else:
            raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak valid.")

    decode_kwargs: dict[str, Any] = {
        "algorithms": ["ES256", "RS256"],
        "audience": "authenticated",
        "options": {"require": ["exp", "sub"]},
    }
    if settings.supabase_url.strip():
        decode_kwargs["issuer"] = f"{settings.supabase_url.rstrip('/')}/auth/v1"

    try:
        return jwt.decode(token, signing_key.key, **decode_kwargs)
    except jwt.PyJWTError as exc:
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tidak valid.") from exc


def _decode_with_secret(token: str, secret: str) -> dict[str, Any]:
    try:
        return jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"require": ["sub"]},
        )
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
    try:
        parsed_user_id = uuid.UUID(str(subject))
    except ValueError as exc:
        raise ProblemError(
            401, "unauthorized", "Unauthorized", "Subjek token tidak valid."
        ) from exc
    principal = Principal(
        kind="user",
        user_id=parsed_user_id,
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


async def require_admin_user(principal: CurrentUser) -> Principal:
    """Strictly requires an authenticated user with app_metadata.role == 'admin' (ADR 0019)."""
    if not principal.is_admin:
        raise ProblemError(
            403,
            "forbidden",
            "Forbidden",
            "Akses khusus admin tim INTERNSYNC.",
        )
    return principal


AdminUser = Annotated[Principal, Depends(require_admin_user)]
OptionalPrincipal = Annotated[Principal, Depends(optional_current_user)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
