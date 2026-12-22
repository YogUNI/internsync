"""Deadline reminders cron service (docs/10 5.6, docs/05 §6)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from app.db import SupabaseAdmin
from app.email_service import (
    EmailError,
    EmailSender,
    reminder_email,
    unsubscribe_token,
)

ELIGIBLE_STATUSES = frozenset({"saved", "preparing", "ready"})
MAX_BATCH = 200


@dataclass
class ReminderRunResult:
    sent: int = 0
    failed: int = 0
    skipped: int = 0
    errors: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {"sent": self.sent, "failed": self.failed, "skipped": self.skipped}


class ReminderService:
    """Selects due reminder rows, sends one email per (application, kind)."""

    def __init__(
        self,
        *,
        admin: SupabaseAdmin | None,
        sender: EmailSender,
        unsubscribe_secret: str,
        web_url: str,
        api_public_url: str,
    ) -> None:
        self._admin = admin
        self._sender = sender
        self._secret = unsubscribe_secret
        self._web_url = web_url.rstrip("/")
        self._api_url = api_public_url.rstrip("/")

    async def run(self, today: date | None = None) -> ReminderRunResult:
        result = ReminderRunResult()
        if self._admin is None or not self._secret:
            return result

        day = (today or datetime.now(UTC).date()).isoformat()
        rows = await self._admin.select(
            "reminders",
            params={
                "select": (
                    "id,user_id,application_id,kind,send_on,"
                    "applications(status,deadline,posting_id,"
                    "postings(title,company))"
                ),
                "send_on": f"lte.{day}",
                "sent_at": "is.null",
                "order": "send_on.asc",
            },
            limit=MAX_BATCH,
        )

        emails: dict[str, str | None] = {}
        consents: dict[str, bool] = {}

        for row in rows:
            reminder_id = str(row["id"])
            user_id = str(row["user_id"])
            application = row.get("applications") or {}
            status = application.get("status")
            posting = application.get("postings") or {}

            if status not in ELIGIBLE_STATUSES or not posting.get("title"):
                await self._admin.delete("reminders", params={"id": f"eq.{reminder_id}"})
                result.skipped += 1
                continue

            if user_id not in consents:
                latest = await self._admin.select_one(
                    "consents",
                    params={
                        "user_id": f"eq.{user_id}",
                        "purpose": "eq.reminders",
                        "order": "created_at.desc",
                    },
                )
                consents[user_id] = bool(latest and latest.get("granted"))
            if not consents[user_id]:
                result.skipped += 1
                continue

            if user_id not in emails:
                profile = await self._admin.auth_user(uuid.UUID(user_id))
                address = profile.get("email") if profile else None
                emails[user_id] = str(address) if address else None
            address = emails[user_id]
            if not address:
                await self._admin.update(
                    "reminders",
                    params={"id": f"eq.{reminder_id}"},
                    values={"error": "email_pengguna_tidak_ditemukan"},
                )
                result.failed += 1
                continue

            token = unsubscribe_token(user_id, self._secret)
            message = reminder_email(
                to=address,
                kind=str(row["kind"]),
                title=str(posting["title"]),
                company=posting.get("company"),
                deadline=str(application.get("deadline") or ""),
                posting_id=str(application.get("posting_id") or ""),
                unsubscribe_url=f"{self._api_url}/v1/email/unsubscribe?token={token}",
                web_url=self._web_url,
            )
            try:
                await self._sender.send(message)
            except EmailError as exc:
                await self._admin.update(
                    "reminders",
                    params={"id": f"eq.{reminder_id}"},
                    values={"error": str(exc)[:300]},
                )
                result.failed += 1
                result.errors.append(str(exc))
                continue

            await self._admin.update(
                "reminders",
                params={"id": f"eq.{reminder_id}"},
                values={
                    "sent_at": datetime.now(UTC).isoformat(),
                    "error": None,
                },
            )
            result.sent += 1

        return result