from __future__ import annotations

import re
import time
import uuid
from collections.abc import Awaitable, Callable

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.logging import get_logger

REQUEST_ID_HEADER = "x-request-id"
_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

SECURITY_HEADERS: tuple[tuple[str, str], ...] = (
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "no-referrer"),
    ("X-Frame-Options", "DENY"),
)

# 8 MB accommodates 5 MB posters encoded in base64 (~6.7 MB) plus JSON wrapper.
MAX_REQUEST_BODY_BYTES = 8 * 1024 * 1024

_logger = get_logger("internsync.http")


class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    """Reject oversized HTTP request bodies with 413 payload_too_large (docs/05 §1)."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > MAX_REQUEST_BODY_BYTES:
                    from app.errors import problem_response

                    return problem_response(
                        request,
                        status=413,
                        code="payload_too_large",
                        title="Payload too large",
                        detail="Ukuran permintaan melebihi batas maksimal 8 MB.",
                    )
            except ValueError:
                pass
        return await call_next(request)


def sanitize_request_id(raw: str | None) -> str:
    """Accept only short, safe client request IDs; otherwise mint a fresh hex UUID."""
    if raw and _SAFE_REQUEST_ID_RE.fullmatch(raw):
        return raw
    return uuid.uuid4().hex


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach baseline security headers to every API response (docs/08 §3)."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        for name, value in SECURITY_HEADERS:
            response.headers.setdefault(name, value)
        return response


class RequestIdMiddleware(BaseHTTPMiddleware):
    """Stamp request_id on every request/response and emit PII-free JSON access logs."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        request_id = sanitize_request_id(request.headers.get(REQUEST_ID_HEADER))
        request.state.request_id = request_id
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(request_id=request_id)
        started = time.perf_counter()
        try:
            response = await call_next(request)
            duration_ms = round((time.perf_counter() - started) * 1000, 2)
            response.headers[REQUEST_ID_HEADER] = request_id
            # Log path only (never query string, headers, or body) to avoid leaking tokens/PII.
            _logger.info(
                "http_request",
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                status_code=response.status_code,
                duration_ms=duration_ms,
            )
            return response
        finally:
            structlog.contextvars.clear_contextvars()
