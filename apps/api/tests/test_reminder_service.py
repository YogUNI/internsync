"""Reminder emails: rendering, unsubscribe token, cron selection rules (docs/10 5.6)."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from app.email_service import (
    FakeSender,
    reminder_email,
    unsubscribe_token,
    verify_unsubscribe_token,
)
from app.reminder_service import ReminderService

SECRET = "test-unsubscribe-secret"


class FakeAdmin:
    """Minimal in-memory stand-in for SupabaseAdmin used by ReminderService."""

    def __init__(
        self, reminders: list[dict[str, Any]], *, consents: dict[str, bool] | None = None
    ) -> None:
        self.reminders = {str(r["id"]): dict(r) for r in reminders}
        self.consents = consents or {}
        self.users: dict[str, str] = {}
        self.deleted: list[str] = []
        self.sent_filter: list[str] = []

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        assert table == "reminders"
        cutoff = params["send_on"].split("lte.", 1)[1]
        rows = []
        for row in self.reminders.values():
            if row.get("sent_at") is not None:
                continue
            if str(row["send_on"]) > cutoff:
                continue
            reminders_embedded = dict(row)
            rows.append(reminders_embedded)
        return rows

    async def select_one(self, table: str, *, params: dict[str, str]) -> dict[str, Any] | None:
        assert table == "consents"
        user_id = params["user_id"].split("eq.", 1)[1]
        if user_id not in self.consents:
            return None
        return {"granted": self.consents[user_id]}

    async def auth_user(self, user_id: uuid.UUID) -> dict[str, Any] | None:
        email = self.users.get(str(user_id))
        return {"email": email} if email else None

    async def update(
        self, table: str, *, params: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        assert table == "reminders"
        key = params["id"].split("eq.", 1)[1]
        self.reminders[key].update(values)
        return [self.reminders[key]]

    async def delete(self, table: str, *, params: dict[str, str]) -> None:
        assert table == "reminders"
        key = params["id"].split("eq.", 1)[1]
        self.deleted.append(key)
        self.reminders.pop(key, None)


def _row(
    kind: str, *, status: str = "preparing", send_on: str = "2026-12-20", user_id: str | None = None
) -> dict[str, Any]:
    uid = user_id or str(uuid.uuid4())
    return {
        "id": str(uuid.uuid4()),
        "user_id": uid,
        "application_id": str(uuid.uuid4()),
        "kind": kind,
        "send_on": send_on,
        "sent_at": None,
        "applications": {
            "status": status,
            "deadline": "2026-12-27",
            "posting_id": str(uuid.uuid4()),
            "postings": {"title": "Praktik PR", "company": "Kantor Berita"},
        },
    }


def _service(admin: FakeAdmin, sender: FakeSender) -> ReminderService:
    return ReminderService(
        admin=admin,  # type: ignore[arg-type]
        sender=sender,
        unsubscribe_secret=SECRET,
        web_url="https://internsync.test",
        api_public_url="https://api.internsync.test",
    )


# --- email rendering and token ------------------------------------------------


def test_token_round_trip_and_tamper_rejection() -> None:
    user_id = uuid.uuid4()
    token = unsubscribe_token(user_id, SECRET)
    assert verify_unsubscribe_token(token, SECRET) == user_id
    assert verify_unsubscribe_token(token, "another-secret") is None
    assert verify_unsubscribe_token(f"{user_id}|reminders|palsu", SECRET) is None
    assert verify_unsubscribe_token("", SECRET) is None


def test_reminder_email_is_indonesian_and_has_unsubscribe_link() -> None:
    message = reminder_email(
        to="uji@internsync.test",
        kind="d3",
        title="Praktik PR",
        company="Kantor Berita",
        deadline="2026-12-27",
        posting_id="abc",
        unsubscribe_url="https://api.test/v1/email/unsubscribe?token=x",
        web_url="https://internsync.test",
    )
    assert "3 hari lagi" in message.text
    assert "2026-12-27" in message.text
    assert "https://internsync.test/peta/abc" in message.text
    assert "https://api.test/v1/email/unsubscribe?token=x" in message.text
    assert "Praktik PR" in message.subject or "tenggat" in message.subject.lower()


# --- cron selection rules -----------------------------------------------------


async def test_one_email_per_application_and_kind() -> None:
    user_id = str(uuid.uuid4())
    d3 = _row("d3", user_id=user_id)
    d7 = _row("d7", user_id=user_id)
    admin = FakeAdmin([d3, d7], consents={user_id: True})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender()

    first = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert first.sent == 2 and first.failed == 0
    assert [m.to for m in sender.sent] == ["uji@internsync.test", "uji@internsync.test"]

    # Second run the same day: every row is marked sent, nothing new goes out.
    second = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert second.sent == 0
    assert len(sender.sent) == 2
    assert admin.reminders[d3["id"]]["sent_at"] is not None
    assert admin.reminders[d7["id"]]["error"] is None


async def test_applied_application_gets_no_email() -> None:
    user_id = str(uuid.uuid4())
    applied = _row("d1", status="applied", user_id=user_id)
    admin = FakeAdmin([applied], consents={user_id: True})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender()

    result = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert result.sent == 0
    assert sender.sent == []
    assert applied["id"] in admin.deleted


async def test_revoked_consent_sends_nothing() -> None:
    user_id = str(uuid.uuid4())
    row = _row("d1", user_id=user_id)
    admin = FakeAdmin([row], consents={user_id: False})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender()

    result = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert result.sent == 0
    assert result.skipped == 1
    assert sender.sent == []
    assert row["id"] in admin.deleted


async def test_not_due_yet_is_left_alone() -> None:
    user_id = str(uuid.uuid4())
    row = _row("d7", send_on="2026-12-25", user_id=user_id)
    admin = FakeAdmin([row], consents={user_id: True})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender()

    result = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert result.sent == 0
    assert sender.sent == []
    assert admin.reminders[row["id"]]["sent_at"] is None


async def test_provider_failure_records_error_for_retry() -> None:
    user_id = str(uuid.uuid4())
    row = _row("d3", user_id=user_id)
    admin = FakeAdmin([row], consents={user_id: True})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender(fail_with="penyedia email menolak: 500")

    result = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert result.failed == 1 and result.sent == 0
    assert "500" in admin.reminders[row["id"]]["error"]
    assert admin.reminders[row["id"]]["sent_at"] is None

    sender.fail_with = None
    retry = await _service(admin, sender).run(today=date(2026, 12, 21))
    assert retry.sent == 1
    assert admin.reminders[row["id"]]["error"] is None


def test_expired_unsubscribe_token_is_rejected() -> None:
    user_id = uuid.uuid4()
    token = unsubscribe_token(user_id, SECRET, ttl_days=1, now=1_000_000)
    assert verify_unsubscribe_token(token, SECRET, now=1_000_000 + 3600) == user_id
    assert verify_unsubscribe_token(token, SECRET, now=1_000_000 + 90_000) is None


async def test_overdue_reminders_send_only_closest_and_skip_expired_deadline() -> None:
    user_id = str(uuid.uuid4())
    app_id = str(uuid.uuid4())
    r_d7 = _row("d7", send_on="2026-12-20", user_id=user_id)
    r_d3 = _row("d3", send_on="2026-12-24", user_id=user_id)
    r_d7["application_id"] = app_id
    r_d3["application_id"] = app_id
    r_expired = _row("d1", send_on="2026-12-19", user_id=user_id)
    r_expired["applications"]["deadline"] = "2026-12-20"
    r_foreign = _row("d3", send_on="2026-12-24", user_id=user_id)
    r_foreign["applications"]["postings"]["user_id"] = str(uuid.uuid4())

    admin = FakeAdmin([r_d7, r_d3, r_expired, r_foreign], consents={user_id: True})
    admin.users[user_id] = "uji@internsync.test"
    sender = FakeSender()

    result = await _service(admin, sender).run(today=date(2026, 12, 25))
    assert result.sent == 1
    assert result.skipped == 3
    assert len(sender.sent) == 1
    assert "3 hari" in sender.sent[0].subject
    assert r_d7["id"] in admin.deleted
    assert r_expired["id"] in admin.deleted
    assert r_foreign["id"] in admin.deleted
