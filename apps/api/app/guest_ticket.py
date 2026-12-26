"""Guest access: stateless ticket + in-memory hourly slot counter (ADR 0005)."""

from __future__ import annotations

import time
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any

import jwt

from app.errors import ProblemError

AUDIENCE = "guest-extraction"
TICKET_TTL_MINUTES = 60
GUEST_LIMIT_PER_HOUR = 5
MAX_PAYLOAD_BYTES = 64 * 1024


DEFAULT_MAX_TRACKED_IPS = 10_000


@dataclass
class GuestTickets:
    """Signs extraction results and counts usage per IP.

    The ticket is stateless (no DB row, ADR 0005). The counter lives in memory,
    exact for a single process; the multi-worker caveat is noted in docs/11.
    """

    secret: str
    limit_per_hour: int = GUEST_LIMIT_PER_HOUR
    max_tracked_ips: int = DEFAULT_MAX_TRACKED_IPS
    _hits: dict[str, list[float]] = field(default_factory=lambda: defaultdict(list))

    def __post_init__(self) -> None:
        if not self.secret:
            raise ValueError("GUEST_TICKET_SECRET belum diisi")

    def _prune_stale_ips(self, cutoff: float) -> None:
        stale = [ip for ip, stamps in self._hits.items() if not any(s > cutoff for s in stamps)]
        for ip in stale:
            del self._hits[ip]
        while len(self._hits) >= self.max_tracked_ips:
            oldest_ip = next(iter(self._hits))
            del self._hits[oldest_ip]

    def _recent(self, ip: str) -> list[float]:
        cutoff = time.time() - 3600
        if ip not in self._hits and len(self._hits) >= self.max_tracked_ips:
            self._prune_stale_ips(cutoff)
        kept = [stamp for stamp in self._hits.get(ip, []) if stamp > cutoff]
        if kept:
            self._hits[ip] = kept
        else:
            self._hits.pop(ip, None)
        return kept

    def take_slot(self, ip: str) -> bool:
        recent = self._recent(ip)
        if len(recent) >= self.limit_per_hour:
            return False
        recent.append(time.time())
        self._hits[ip] = recent
        return True

    def remaining(self, ip: str) -> int:
        return max(0, self.limit_per_hour - len(self._recent(ip)))

    def encode(
        self,
        result: dict[str, Any],
        pipeline_version: str,
        *,
        text_hash: str = "",
        source_type: str = "text",
        doc_kind: str = "lowongan",
    ) -> str:
        now = int(time.time())
        claims: dict[str, Any] = {
            "aud": AUDIENCE,
            "iat": now,
            "exp": now + TICKET_TTL_MINUTES * 60,
            "jti": uuid.uuid4().hex,
            "ticket": {
                "result": result,
                "pipeline_version": pipeline_version,
                "status": "needs_review",
                "text_hash": text_hash,
                "source_type": source_type,
                "doc_kind": doc_kind,
            },
        }
        token = jwt.encode(claims, self.secret, algorithm="HS256")
        if len(token.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise ProblemError(
                413,
                "payload_too_large",
                "Payload too large",
                "Ukuran tiket hasil ekstraksi melebihi batas 64 KB.",
            )
        return token

    def decode(self, token: str) -> dict[str, Any]:
        if len(token.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise ProblemError(
                413,
                "payload_too_large",
                "Payload too large",
                "Ukuran tiket melebihi batas 64 KB.",
            )
        try:
            claims = jwt.decode(token, self.secret, algorithms=["HS256"], audience=AUDIENCE)
        except jwt.ExpiredSignatureError as exc:
            raise ProblemError(
                401, "unauthorized", "Unauthorized", "Tiket kedaluwarsa."
            ) from exc
        except jwt.PyJWTError as exc:
            raise ProblemError(401, "unauthorized", "Unauthorized", "Tiket tidak valid.") from exc
        payload = claims.get("ticket") or {}
        if not isinstance(payload, dict) or "result" not in payload:
            raise ProblemError(422, "validation_error", "Validation error", "Isi tiket kosong.")
        return payload