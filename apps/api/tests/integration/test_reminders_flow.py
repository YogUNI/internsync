"""Reminder scheduling and delivery against local Supabase (docs/10 5.6)."""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from typing import Any

import httpx
from fastapi import FastAPI

from app.db import SupabaseAdmin
from app.email_service import FakeSender, unsubscribe_token
from app.errors import register_exception_handlers
from app.reminder_service import ReminderService
from app.routers.reminders import router as reminders_router

from .conftest import needs_supabase, settings

pytestmark = needs_supabase

SECRET = "integration-unsubscribe-secret"
# Relative to today so Postgres sync_reminders (deadline >= current_date) never rots.
DEADLINE = date.today() + timedelta(days=30)


async def _posting(admin: SupabaseAdmin, user_id: uuid.UUID) -> str:
    rows = await admin.insert(
        "postings",
        [
            {
                "user_id": str(user_id),
                "title": "Praktik PR",
                "company": "Kantor Berita",
                "requirements": {"schema_version": 1, "job_type": "mandiri"},
            }
        ],
    )
    return str(rows[0]["id"])


async def _application(admin: SupabaseAdmin, user_id: uuid.UUID, posting_id: str) -> str:
    rows = await admin.insert(
        "applications",
        [
            {
                "user_id": str(user_id),
                "posting_id": posting_id,
                "status": "preparing",
                "deadline": DEADLINE.isoformat(),
            }
        ],
    )
    return str(rows[0]["id"])


async def _grant(admin: SupabaseAdmin, user_id: uuid.UUID, granted: bool = True) -> None:
    await admin.insert(
        "consents",
        [
            {
                "user_id": str(user_id),
                "purpose": "reminders",
                "policy_version": "v1",
                "granted": granted,
            }
        ],
    )


async def _advance(admin: SupabaseAdmin, application_id: str, *statuses: str) -> None:
    """Walk the one-step-at-a-time status guard (docs/10 5.5)."""
    for status in statuses:
        await admin.update(
            "applications",
            params={"id": f"eq.{application_id}"},
            values={"status": status},
        )


async def _reminders(admin: SupabaseAdmin, application_id: str) -> list[dict[str, Any]]:
    return await admin.select(
        "reminders",
        params={"application_id": f"eq.{application_id}", "order": "kind.asc"},
    )


async def test_deadline_and_consent_drive_reminder_rows(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    posting_id = await _posting(admin, user_id)
    application_id = await _application(admin, user_id, posting_id)

    # No consent yet: a deadline alone creates nothing.
    assert await _reminders(admin, application_id) == []

    await _grant(admin, user_id)
    rows = await _reminders(admin, application_id)
    d1 = (DEADLINE - timedelta(days=1)).isoformat()
    d3 = (DEADLINE - timedelta(days=3)).isoformat()
    d7 = (DEADLINE - timedelta(days=7)).isoformat()
    assert [(r["kind"], r["send_on"]) for r in rows] == [
        ("d1", d1),
        ("d3", d3),
        ("d7", d7),
    ]

    # Moving the deadline moves send_on and clears sent_at when it changed.
    moved_deadline = DEADLINE + timedelta(days=3)
    await admin.update(
        "reminders",
        params={"application_id": f"eq.{application_id}", "kind": "eq.d7"},
        values={"sent_at": f"{d7}T01:00:00+00:00"},
    )
    await admin.update(
        "applications",
        params={"id": f"eq.{application_id}"},
        values={"deadline": moved_deadline.isoformat()},
    )
    moved = {r["kind"]: r for r in await _reminders(admin, application_id)}
    assert moved["d7"]["send_on"] == (moved_deadline - timedelta(days=7)).isoformat()
    assert moved["d7"]["sent_at"] is None
    assert moved["d3"]["send_on"] == (moved_deadline - timedelta(days=3)).isoformat()

    # Withdrawing the consent removes every pending reminder.
    await _grant(admin, user_id, granted=False)
    assert await _reminders(admin, application_id) == []

    # Granting again re-creates them; going `applied` clears them again.
    await _grant(admin, user_id)
    assert len(await _reminders(admin, application_id)) == 3
    await _advance(admin, application_id, "preparing", "ready", "applied")
    assert await _reminders(admin, application_id) == []


async def test_cron_sends_one_email_per_kind_and_skips_applied(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    await _grant(admin, user_id)
    posting_one = await _posting(admin, user_id)
    app_one = await _application(admin, user_id, posting_one)
    posting_two = await _posting(admin, user_id)
    app_two = await _application(admin, user_id, posting_two)
    await _advance(admin, app_two, "ready", "applied")

    sender = FakeSender()
    service = ReminderService(
        admin=admin,
        sender=sender,
        unsubscribe_secret=SECRET,
        web_url="https://internsync.test",
        api_public_url="https://api.internsync.test",
    )

    run_today = DEADLINE - timedelta(days=2)
    first = await service.run(today=run_today)
    rows_one = await _reminders(admin, app_one)
    sent_kinds = sorted(r["kind"] for r in rows_one if r["sent_at"] is not None)
    # Both d7 and d3 were due on run_today: only the closest (d3) is sent; missed d7 is cleaned up.
    assert sent_kinds == ["d3"]
    assert first.failed == 0
    assert first.sent >= 1

    second = await service.run(today=run_today)
    assert second.sent == 0
    rows_after = await _reminders(admin, app_one)
    assert sorted(r["kind"] for r in rows_after if r["sent_at"] is not None) == ["d3"]

    # The `applied` application never produced a reminder row.
    assert await _reminders(admin, app_two) == []
    assert [r for r in rows_after if r["kind"] == "d1"][0]["sent_at"] is None


async def test_unsubscribe_endpoint_revokes_and_clears_reminders(
    user_id: uuid.UUID, admin: SupabaseAdmin
) -> None:
    await _grant(admin, user_id)
    posting_id = await _posting(admin, user_id)
    application_id = await _application(admin, user_id, posting_id)
    assert len(await _reminders(admin, application_id)) == 3

    app = FastAPI()
    register_exception_handlers(app)
    app.state.settings = settings().model_copy(
        update={"cron_shared_secret": SECRET, "email_unsubscribe_secret": ""}
    )
    app.state.admin = admin
    app.include_router(reminders_router, prefix="/v1")

    token = unsubscribe_token(user_id, SECRET)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        confirm_page = await client.get("/v1/email/unsubscribe", params={"token": token})
        assert confirm_page.status_code == 200
        assert "Matikan pengingat" in confirm_page.text
        # GET does not revoke consent yet.
        assert len(await _reminders(admin, application_id)) == 3

        response = await client.post("/v1/email/unsubscribe", data={"token": token})
    assert response.status_code == 200
    assert "Pengingat dimatikan" in response.text

    consent = await admin.select_one(
        "consents",
        params={
            "user_id": f"eq.{user_id}",
            "purpose": "eq.reminders",
            "order": "created_at.desc",
        },
    )
    assert consent is not None and consent["granted"] is False
    assert await _reminders(admin, application_id) == []

    # Nothing goes out after unsubscribing.
    sender = FakeSender()
    service = ReminderService(
        admin=admin,
        sender=sender,
        unsubscribe_secret=SECRET,
        web_url="https://internsync.test",
        api_public_url="https://api.internsync.test",
    )
    result = await service.run(today=DEADLINE - timedelta(days=2))
    assert result.sent == 0
    assert sender.sent == []