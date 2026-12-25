"""Structured JSON logging with PII scrubbing (docs/08 §3, docs/10 6.6)."""

from __future__ import annotations

import logging
import re
import sys
from collections.abc import MutableMapping
from typing import Any

import structlog

REDACTED = "[REDACTED]"

_SENSITIVE_KEY_FRAGMENTS: tuple[str, ...] = (
    "email",
    "authorization",
    "cookie",
    "token",
    "password",
    "secret",
    "api_key",
    "source_text",
    "transcript",
    "profile",
    "payload",
    "body",
)
_EXACT_SENSITIVE_KEYS: frozenset[str] = frozenset({"text", "raw_text", "nim", "nik", "phone"})

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")
_BEARER_RE = re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]+")
_QUERY_SECRET_RE = re.compile(r"(?i)\b(token|api_key|key|secret|password)=[^&\s]+")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?62|0)8\d{8,12}(?!\d)")
_NIK_RE = re.compile(r"(?<!\d)\d{16}(?!\d)")


def _is_sensitive_key(key: str) -> bool:
    lowered = key.lower()
    if lowered in _EXACT_SENSITIVE_KEYS:
        return True
    return any(fragment in lowered for fragment in _SENSITIVE_KEY_FRAGMENTS)


def _scrub_string(value: str) -> str:
    cleaned = _BEARER_RE.sub(f"Bearer {REDACTED}", value)
    cleaned = _JWT_RE.sub(REDACTED, cleaned)
    cleaned = _QUERY_SECRET_RE.sub(rf"\1={REDACTED}", cleaned)
    cleaned = _EMAIL_RE.sub(REDACTED, cleaned)
    cleaned = _PHONE_RE.sub(REDACTED, cleaned)
    cleaned = _NIK_RE.sub(REDACTED, cleaned)
    return cleaned


def _scrub_value(value: Any) -> Any:
    if isinstance(value, str):
        return _scrub_string(value)
    if isinstance(value, dict):
        return {
            k: REDACTED if _is_sensitive_key(str(k)) else _scrub_value(v)
            for k, v in value.items()
        }
    if isinstance(value, list):
        return [_scrub_value(item) for item in value]
    if isinstance(value, tuple):
        return tuple(_scrub_value(item) for item in value)
    return value


def scrub_pii(
    _logger: Any,
    _method_name: str,
    event_dict: MutableMapping[str, Any],
) -> MutableMapping[str, Any]:
    """Structlog processor that strips PII keys and patterns before rendering."""
    for key in list(event_dict.keys()):
        if _is_sensitive_key(str(key)):
            event_dict[key] = REDACTED
        else:
            event_dict[key] = _scrub_value(event_dict[key])
    return event_dict


_CONFIGURED = False


def configure_logging() -> None:
    """Configure structlog once to emit single-line JSON without PII."""
    global _CONFIGURED
    if _CONFIGURED:
        return
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            scrub_pii,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        logger_factory=structlog.PrintLoggerFactory(file=sys.stdout),
        cache_logger_on_first_use=False,
    )
    # Silence uvicorn's raw access logger so query strings (e.g. ?token=...) never leak;
    # RequestIdMiddleware emits structured JSON `http_request` logs instead.
    access_logger = logging.getLogger("uvicorn.access")
    access_logger.disabled = True
    access_logger.propagate = False
    _CONFIGURED = True


def get_logger(name: str = "internsync.api") -> structlog.stdlib.BoundLogger | Any:
    return structlog.get_logger(name)
