"""Outbound email for deadline reminders (docs/10 5.6)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import time
import uuid
from dataclasses import dataclass
from typing import Protocol

import httpx

RESEND_ENDPOINT = "https://api.resend.com/emails"


class EmailError(RuntimeError):
    pass


@dataclass(frozen=True)
class OutgoingEmail:
    to: str
    subject: str
    text: str


class EmailSender(Protocol):
    async def send(self, email: OutgoingEmail) -> str:
        """Send one message; returns the provider id or raises `EmailError`."""
        ...


class ResendSender:
    """Resend HTTP API (`RESEND_API_KEY` + `EMAIL_FROM`)."""

    def __init__(
        self,
        *,
        api_key: str,
        from_email: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._from = from_email
        self._transport = transport

    async def send(self, email: OutgoingEmail) -> str:
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "from": self._from,
            "to": [email.to],
            "subject": email.subject,
            "text": email.text,
        }
        try:
            async with httpx.AsyncClient(
                timeout=15, transport=self._transport
            ) as client:
                response = await client.post(RESEND_ENDPOINT, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise EmailError("penyedia email tidak bisa dihubungi") from exc
        if response.status_code >= 400:
            raise EmailError(f"penyedia email menolak: {response.status_code}")
        body = response.json() if response.content else {}
        return str(body.get("id") or "sent")


class FakeSender:
    """In-memory sender for tests; can fail on demand."""

    def __init__(self, *, fail_with: str | None = None) -> None:
        self.sent: list[OutgoingEmail] = []
        self.fail_with = fail_with

    async def send(self, email: OutgoingEmail) -> str:
        if self.fail_with:
            raise EmailError(self.fail_with)
        self.sent.append(email)
        return f"fake-{len(self.sent)}"


UNSUBSCRIBE_TTL_DAYS = 30


def sign_unsubscribe(token_payload: str, secret: str) -> str:
    digest = hmac.new(secret.encode("utf-8"), token_payload.encode("utf-8"), hashlib.sha256)
    return base64.urlsafe_b64encode(digest.digest()).decode("ascii").rstrip("=")


def unsubscribe_token(
    user_id: uuid.UUID | str,
    secret: str,
    *,
    ttl_days: int = UNSUBSCRIBE_TTL_DAYS,
    now: float | None = None,
) -> str:
    exp = int((now if now is not None else time.time()) + ttl_days * 86400)
    payload = f"{user_id}|reminders|{exp}"
    return f"{payload}|{sign_unsubscribe(payload, secret)}"


def verify_unsubscribe_token(
    token: str, secret: str, *, now: float | None = None
) -> uuid.UUID | None:
    parts = token.split("|")
    if len(parts) != 4 or not secret:
        return None
    raw_id, purpose, raw_exp, signature = parts
    if purpose != "reminders":
        return None
    expected = sign_unsubscribe(f"{raw_id}|{purpose}|{raw_exp}", secret)
    if not hmac.compare_digest(expected, signature):
        return None
    try:
        exp = int(raw_exp)
        current = int(now if now is not None else time.time())
        if exp < current:
            return None
        return uuid.UUID(raw_id)
    except ValueError:
        return None


REMINDER_SUBJECT = {
    "d7": "Tenggat lamaran tinggal 7 hari",
    "d3": "3 hari lagi menuju tenggat lamaran",
    "d1": "Besok tenggat lamaranmu",
}

REMINDER_DAYS = {"d7": 7, "d3": 3, "d1": 1}


def reminder_email(
    *,
    to: str,
    kind: str,
    title: str,
    company: str | None,
    deadline: str,
    posting_id: str,
    unsubscribe_url: str,
    web_url: str = "http://localhost:3000",
) -> OutgoingEmail:
    """Plain-text Indonesian reminder; never contains profile data."""
    days = REMINDER_DAYS.get(kind, 0)
    where = f" di {company}" if company else ""
    when = f"tinggal {days} hari lagi" if days else "sudah dekat"
    if kind == "d1":
        when = "besok"
    body = (
        f"Halo,\n\n"
        f"Tenggat lamaran {title}{where} {when} ({deadline}).\n"
        f"Buka peta persiapanmu: {web_url}/peta/{posting_id}\n\n"
        f"Kamu menerima email ini karena menyalakan pengingat tenggat di INTERNSYNC.\n"
        f"Matikan pengingat: {unsubscribe_url}\n"
    )
    return OutgoingEmail(
        to=to,
        subject=REMINDER_SUBJECT.get(kind, "Pengingat tenggat lamaran"),
        text=body,
    )