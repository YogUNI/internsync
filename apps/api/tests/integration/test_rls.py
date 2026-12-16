"""Cross-user isolation tests against the local Supabase stack (docs/10 1.6).

Requires `npx supabase start` (or CI service) with SUPABASE_URL pointing at the
stack and the anon + service-role keys exported. Skipped otherwise so `pytest`
stays green in environments without Supabase.
"""

import os
import secrets
from typing import Any

import httpx
import pytest

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

pytestmark = pytest.mark.skipif(
    not (SUPABASE_URL and ANON_KEY and SERVICE_KEY),
    reason="Supabase env (SUPABASE_URL/ANON_KEY/SERVICE_ROLE_KEY) not set",
)


def _service() -> httpx.Client:
    return httpx.Client(
        base_url=SUPABASE_URL,
        headers={"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"},
        timeout=20,
    )


def _as(token: str) -> httpx.Client:
    return httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={
            "apikey": ANON_KEY,
            "Authorization": f"Bearer {token}",
            "Prefer": "return=representation",
        },
        timeout=20,
    )


def _sign_in(email: str) -> tuple[str, str]:
    """Create a confirmed user and return (user_id, access_token)."""
    password = secrets.token_urlsafe(16)
    with _service() as client:
        created = client.post(
            "/auth/v1/admin/users",
            json={"email": email, "password": password, "email_confirm": True},
        )
        assert created.status_code in (200, 201), created.text
        user_id: str = created.json()["id"]
    with httpx.Client(base_url=SUPABASE_URL, timeout=20) as client:
        login = client.post(
            "/auth/v1/token",
            params={"grant_type": "password"},
            json={"email": email, "password": password},
            headers={"apikey": ANON_KEY},
        )
        assert login.status_code == 200, login.text
        return user_id, login.json()["access_token"]


def _posting_requirements() -> dict[str, Any]:
    return {
        "position": {
            "value": "Intern",
            "status": "ditemukan",
            "confidence": 0.9,
            "evidence": [{"quote": "Intern"}],
        }
    }


@pytest.fixture(scope="module")
def two_users() -> tuple[dict[str, str], dict[str, str]]:
    suffix = secrets.token_hex(4)
    a_id, a_token = _sign_in(f"rls-a-{suffix}@internsync.test")
    b_id, b_token = _sign_in(f"rls-b-{suffix}@internsync.test")
    return (
        {"id": a_id, "token": a_token},
        {"id": b_id, "token": b_token},
    )


def test_profiles_are_isolated(two_users: tuple[dict[str, str], dict[str, str]]) -> None:
    a, b = two_users
    with _as(a["token"]) as client:
        created = client.post(
            "/profiles",
            json={"user_id": a["id"], "program_name": "Ilmu Komunikasi", "semester": 5},
        )
        assert created.status_code == 201, created.text

    with _as(b["token"]) as client:
        own = client.post(
            "/profiles",
            json={"user_id": b["id"], "program_name": "Teknik Informatika", "semester": 3},
        )
        assert own.status_code == 201, own.text

        rows = client.get("/profiles", params={"select": "user_id,program_name"})
        assert rows.status_code == 200, rows.text
        assert [row["user_id"] for row in rows.json()] == [b["id"]]

        foreign = client.get("/profiles", params={"user_id": f"eq.{a['id']}"})
        assert foreign.json() == []

        hijack = client.patch(
            "/profiles", params={"user_id": f"eq.{a['id']}"}, json={"semester": 2}
        )
        assert hijack.status_code in (200, 204)
        assert hijack.text in ("", "[]")

        steal = client.post(
            "/profiles", json={"user_id": a["id"], "program_name": "Bukan Punyamu"}
        )
        assert steal.status_code in (401, 403, 409)


def test_consents_are_isolated(two_users: tuple[dict[str, str], dict[str, str]]) -> None:
    a, b = two_users
    with _as(a["token"]) as client:
        created = client.post(
            "/consents",
            json={
                "user_id": a["id"],
                "purpose": "reminders",
                "policy_version": "v1",
                "granted": True,
            },
        )
        assert created.status_code == 201, created.text

        forged = client.post(
            "/consents",
            json={
                "user_id": b["id"],
                "purpose": "reminders",
                "policy_version": "v1",
                "granted": True,
            },
        )
        assert forged.status_code == 403, forged.text

    with _as(b["token"]) as client:
        rows = client.get("/consents", params={"select": "user_id"})
        assert rows.status_code == 200
        assert all(row["user_id"] == b["id"] for row in rows.json())


def test_applications_and_tasks_are_isolated(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    a, b = two_users

    # postings are API-server-only writes, so seed A's posting with the service key.
    with _service() as client:
        posting = client.post(
            "/rest/v1/postings",
            json={
                "user_id": a["id"],
                "title": "PR Intern",
                "company": "PT RLS",
                "job_type": "mandiri",
                "requirements": _posting_requirements(),
            },
            headers={
                "apikey": SERVICE_KEY,
                "Authorization": f"Bearer {SERVICE_KEY}",
                "Prefer": "return=representation",
            },
        )
        assert posting.status_code == 201, posting.text
        posting_id = posting.json()[0]["id"]

    with _as(a["token"]) as client:
        app_created = client.post(
            "/applications", json={"user_id": a["id"], "posting_id": posting_id}
        )
        assert app_created.status_code == 201, app_created.text
        application_id = app_created.json()[0]["id"]

        task_created = client.post(
            "/tasks",
            json={
                "user_id": a["id"],
                "application_id": application_id,
                "title": "Perbarui CV",
            },
        )
        assert task_created.status_code == 201, task_created.text

    with _as(b["token"]) as client:
        apps = client.get("/applications", params={"select": "id,user_id"})
        assert apps.status_code == 200
        assert apps.json() == []

        tasks = client.get("/tasks", params={"select": "id,user_id"})
        assert tasks.status_code == 200
        assert tasks.json() == []

        # B must not be able to write rows owned by A, nor reuse A's application.
        forged_app = client.post(
            "/applications", json={"user_id": a["id"], "posting_id": posting_id}
        )
        assert forged_app.status_code == 403, forged_app.text

        forged_task = client.post(
            "/tasks",
            json={
                "user_id": a["id"],
                "application_id": application_id,
                "title": "Bukan punyamu",
            },
        )
        assert forged_task.status_code == 403, forged_task.text

        steal = client.patch(
            "/applications",
            params={"id": f"eq.{application_id}"},
            json={"status": "withdrawn"},
        )
        assert steal.text in ("", "[]")

    with _as(a["token"]) as client:
        untouched = client.get(
            "/applications", params={"id": f"eq.{application_id}", "select": "status"}
        )
        assert untouched.json()[0]["status"] == "saved"
