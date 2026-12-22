"""Shared cron-secret check for internal endpoints (docs/05 §6)."""

from __future__ import annotations

import hmac

from fastapi import Request, Security
from fastapi.security import APIKeyHeader

from app.errors import ProblemError

_cron_header = APIKeyHeader(name="x-cron-secret", auto_error=False)


def require_cron_secret(request: Request, provided: str | None = Security(_cron_header)) -> None:
    settings = request.app.state.settings
    expected = settings.cron_shared_secret
    if not expected or not provided or not hmac.compare_digest(expected, provided):
        raise ProblemError(401, "unauthorized", "Unauthorized", "Header x-cron-secret tidak sah.")