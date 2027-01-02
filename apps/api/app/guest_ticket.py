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
    _spent_jtis: dict[str, float] = field(default_factory=dict)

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
        source_ref: str | None = None,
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
                "source_ref": source_ref,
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

    def _prune_spent_jtis(self) -> None:
        now = time.time()
        expired = [k for k, exp_ts in self._spent_jtis.items() if exp_ts <= now]
        for k in expired:
            del self._spent_jtis[k]
        while len(self._spent_jtis) >= self.max_tracked_ips:
            oldest = next(iter(self._spent_jtis))
            del self._spent_jtis[oldest]

    def is_spent(self, jti: str) -> bool:
        if not jti:
            return False
        exp_ts = self._spent_jtis.get(jti)
        if exp_ts is None:
            return False
        if exp_ts <= time.time():
            self._spent_jtis.pop(jti, None)
            return False
        return True

    def mark_spent(self, jti: str) -> None:
        if not jti:
            return
        self._prune_spent_jtis()
        self._spent_jtis[jti] = time.time() + (TICKET_TTL_MINUTES * 60) + 300

    def decode_with_jti(self, token: str) -> tuple[dict[str, Any], str]:
        if len(token.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise ProblemError(
                413,
                "payload_too_large",
                "Payload too large",
                "Ukuran tiket melebihi batas 64 KB.",
            )
        try:
            claims = jwt.decode(
                token,
                self.secret,
                algorithms=["HS256"],
                audience=AUDIENCE,
                options={"require": ["exp"]},
            )
        except jwt.ExpiredSignatureError as exc:
            raise ProblemError(
                401, "unauthorized", "Unauthorized", "Tiket kedaluwarsa."
            ) from exc
        except jwt.PyJWTError as exc:
            raise ProblemError(401, "unauthorized", "Unauthorized", "Tiket tidak valid.") from exc
        payload = claims.get("ticket") or {}
        if not isinstance(payload, dict) or "result" not in payload:
            raise ProblemError(422, "validation_error", "Validation error", "Isi tiket kosong.")
        return payload, str(claims.get("jti") or "")

    def decode(self, token: str) -> dict[str, Any]:
        payload, _ = self.decode_with_jti(token)
        return payload