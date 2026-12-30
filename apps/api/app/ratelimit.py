"""Rate limiting wiring (slowapi). Limits live in docs/05 §1."""

from __future__ import annotations

import os

from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from starlette.requests import Request
from starlette.responses import Response

from app.config import Settings
from app.deps import rate_limit_key

# Signed-in users: 30/hour per user; guests are capped tighter (5/hour) in the router.
USER_EXTRACTION_LIMIT = "30/hour"
EXTRACTION_READ_LIMIT = "120/hour"
# Confirming extractions writes postings + corrections in a DB transaction.
CONFIRM_LIMIT = "30/hour"
# Deterministic eligibility & plan generation write DB rows per call.
ELIGIBILITY_LIMIT = "60/hour"
PLAN_LIMIT = "60/hour"
# Data exports are heavier reads (docs/05 §1).
EXPORT_LIMIT = "12/hour"
# Account deletion asks for a typed confirmation first; keep it rare.
DELETE_ACCOUNT_LIMIT = "6/hour"
# Public unsubscribe link writes to consents; cap per IP to prevent abuse.
UNSUBSCRIBE_LIMIT = "30/hour"
# Practice Room limits (docs/05 §1, docs/07 §11): 10 sessions/day enforced in DB + rate limit.
PRACTICE_SESSION_LIMIT = "10/day"
PRACTICE_TURN_LIMIT = "120/hour"
PRACTICE_FINISH_LIMIT = "30/hour"
# User feedback submissions (docs/01 F8, docs/04 §2).
FEEDBACK_LIMIT = "30/hour"
# Conversational Assistant SSE consultation endpoint (MAT-23).
ASSISTANT_CHAT_LIMIT = "30/hour"
# Eksplor Magang search & deterministic profile matching (ADR 0016 / G2.2).
OPPORTUNITIES_LIMIT = "60/hour"


def build_limiter(settings: Settings) -> Limiter:
    """The app limiter: settings → env → memory if nothing is configured."""
    storage = (
        settings.rate_limit_storage_uri
        or os.environ.get("RATE_LIMIT_STORAGE_URI")
        or "memory://"
    )
    return Limiter(key_func=rate_limit_key, storage_uri=storage)


# One process-wide limiter for route decorators, configured from the environment.
limiter = build_limiter(Settings())


def rate_limit_handler(request: Request, exc: Exception) -> Response:
    from app.errors import problem_response

    assert isinstance(exc, RateLimitExceeded)
    return problem_response(
        request,
        status=429,
        code="rate_limited",
        title="Too many requests",
        detail="Terlalu banyak permintaan. Coba lagi nanti.",
    )
