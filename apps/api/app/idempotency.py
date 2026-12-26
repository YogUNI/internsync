"""In-memory Idempotency-Key store for expensive POST endpoints (docs/05 §1, docs/15 P1-14)."""

from __future__ import annotations

import hashlib
import json
import time
from dataclasses import dataclass
from typing import Any

from app.errors import ProblemError

DEFAULT_TTL_SECONDS = 600.0
DEFAULT_MAX_ENTRIES = 2048


@dataclass(frozen=True)
class _Entry:
    fingerprint: str
    payload: dict[str, Any]
    headers: dict[str, str]
    expires_at: float


def request_fingerprint(body: dict[str, Any]) -> str:
    """Stable SHA-256 hash of a normalized JSON request body."""
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class IdempotencyStore:
    """Bounded TTL cache keyed by (scope, endpoint, idempotency_key)."""

    def __init__(
        self,
        *,
        ttl_seconds: float = DEFAULT_TTL_SECONDS,
        max_entries: int = DEFAULT_MAX_ENTRIES,
    ) -> None:
        self._ttl = ttl_seconds
        self._max_entries = max(1, max_entries)
        self._entries: dict[tuple[str, str, str], _Entry] = {}

    def _evict(self, now: float) -> None:
        expired = [k for k, v in self._entries.items() if v.expires_at <= now]
        for k in expired:
            del self._entries[k]
        while len(self._entries) >= self._max_entries:
            oldest_key = next(iter(self._entries))
            del self._entries[oldest_key]

    def lookup(
        self,
        *,
        scope: str,
        endpoint: str,
        key: str | None,
        fingerprint: str,
    ) -> tuple[dict[str, Any], dict[str, str]] | None:
        if not key:
            return None
        clean_key = key.strip()
        if not clean_key:
            return None
        now = time.monotonic()
        entry = self._entries.get((scope, endpoint, clean_key))
        if entry is None:
            return None
        if entry.expires_at <= now:
            del self._entries[(scope, endpoint, clean_key)]
            return None
        if entry.fingerprint != fingerprint:
            raise ProblemError(
                409,
                "conflict",
                "Idempotency key conflict",
                "Idempotency-Key sudah dipakai untuk permintaan yang berbeda.",
            )
        return entry.payload, entry.headers

    def save(
        self,
        *,
        scope: str,
        endpoint: str,
        key: str | None,
        fingerprint: str,
        payload: dict[str, Any],
        headers: dict[str, str] | None = None,
    ) -> None:
        if not key:
            return
        clean_key = key.strip()
        if not clean_key:
            return
        now = time.monotonic()
        self._evict(now)
        self._entries[(scope, endpoint, clean_key)] = _Entry(
            fingerprint=fingerprint,
            payload=payload,
            headers=dict(headers or {}),
            expires_at=now + self._ttl,
        )
