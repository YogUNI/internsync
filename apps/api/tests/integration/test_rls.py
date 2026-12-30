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


def test_cross_tenant_fk_injection_is_blocked(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    """Batch 2 P0-02: B cannot attach own application to A's posting or own task to A's app."""
    a, b = two_users
    with _service() as service:
        p = service.post(
            "/rest/v1/postings",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "title": "Rahasia A",
                "company": "PT Rahasia",
                "requirements": _posting_requirements(),
            },
        )
        assert p.status_code == 201, p.text
        a_posting_id = p.json()[0]["id"]

        app_a = service.post(
            "/rest/v1/applications",
            headers={"Prefer": "return=representation"},
            json={"user_id": a["id"], "posting_id": a_posting_id, "status": "saved"},
        )
        assert app_a.status_code == 201, app_a.text
        a_app_id = app_a.json()[0]["id"]

    with _as(b["token"]) as client:
        bad_app = client.post(
            "/applications",
            json={"user_id": b["id"], "posting_id": a_posting_id, "status": "saved"},
        )
        assert bad_app.status_code == 403, bad_app.text

        bad_task = client.post(
            "/tasks",
            json={
                "user_id": b["id"],
                "application_id": a_app_id,
                "title": "Injeksi lintas akun",
            },
        )
        assert bad_task.status_code == 403, bad_task.text


def test_postings_update_restricted_to_archived_only(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    """Batch 2 P1-08: authenticated user may toggle archived, but cannot overwrite requirements."""
    a, _ = two_users
    with _service() as service:
        p = service.post(
            "/rest/v1/postings",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "title": "Lowongan Asli",
                "requirements": _posting_requirements(),
            },
        )
        assert p.status_code == 201, p.text
        posting_id = p.json()[0]["id"]

    with _as(a["token"]) as client:
        tamper = client.patch(
            "/postings",
            params={"id": f"eq.{posting_id}"},
            json={"title": "Diubah Klien", "source_text": "palsu"},
        )
        assert tamper.status_code in (401, 403), tamper.text

        ok_archive = client.patch(
            "/postings",
            params={"id": f"eq.{posting_id}"},
            json={"archived": True},
        )
        assert ok_archive.status_code in (200, 204), ok_archive.text


def test_all_remaining_tables_and_anon_are_isolated(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    """Batch 2 P1-12: verify RLS on all 14 tables + anon role + posters bucket + retention RPC."""
    a, b = two_users
    with _service() as service:
        ext = service.post(
            "/rest/v1/extractions",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "source_type": "text",
                "text_hash": "hash-rls-14",
                "status": "needs_review",
                "pipeline_version": "0.1.0",
                "result": _posting_requirements(),
            },
        )
        assert ext.status_code == 201, ext.text
        ext_id = ext.json()[0]["id"]

        corr = service.post(
            "/rest/v1/extraction_corrections",
            headers={"Prefer": "return=representation"},
            json={
                "extraction_id": ext_id,
                "user_id": a["id"],
                "field": "position",
                "old_value": "A",
                "new_value": "B",
            },
        )
        assert corr.status_code == 201, corr.text

        post = service.post(
            "/rest/v1/postings",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "title": "Magang RLS",
                "requirements": _posting_requirements(),
            },
        )
        assert post.status_code == 201, post.text
        post_id = post.json()[0]["id"]

        elig = service.post(
            "/rest/v1/eligibility_runs",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "posting_id": post_id,
                "profile_snapshot": {},
                "engine_version": "e1",
                "result": {"overall": "layak"},
            },
        )
        assert elig.status_code == 201, elig.text

        sess = service.post(
            "/rest/v1/practice_sessions",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "scenario": "wawancara",
                "style": "ramah",
            },
        )
        assert sess.status_code == 201, sess.text
        sess_id = sess.json()[0]["id"]

        turn = service.post(
            "/rest/v1/practice_turns",
            headers={"Prefer": "return=representation"},
            json={
                "session_id": sess_id,
                "user_id": a["id"],
                "turn_index": 0,
                "role": "interviewer",
                "text": "Halo",
            },
        )
        assert turn.status_code == 201, turn.text

        fb = service.post(
            "/rest/v1/feedback",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "target_type": "extraction",
                "target_id": ext_id,
                "helpful": True,
            },
        )
        assert fb.status_code == 201, fb.text

        fb_assistant = service.post(
            "/rest/v1/feedback",
            headers={"Prefer": "return=representation"},
            json={
                "user_id": a["id"],
                "target_type": "assistant",
                "target_id": ext_id,
                "helpful": True,
                "note": "intent:career_consult",
            },
        )
        assert fb_assistant.status_code == 201, fb_assistant.text

        # Verify purge_expired_data() RPC returns retention summary & expired poster paths.
        purge = service.post("/rest/v1/rpc/purge_expired_data", json={})
        assert purge.status_code == 200, purge.text
        purge_body = purge.json()
        assert set(purge_body.keys()) >= {
            "expired_poster_paths",
            "llm_usage_deleted",
            "audit_logs_deleted",
        }

    # B cannot see A's rows on any owned table and cannot read internal tables.
    with _as(b["token"]) as client:
        for table in (
            "extractions",
            "extraction_corrections",
            "postings",
            "eligibility_runs",
            "reminders",
            "practice_sessions",
            "practice_turns",
            "feedback",
        ):
            res = client.get(f"/{table}", params={"user_id": f"eq.{a['id']}", "select": "id"})
            assert res.status_code == 200, f"{table}: {res.text}"
            assert res.json() == [], f"B saw A's rows in {table}"

        # Server-only tables must reject authenticated reads/writes.
        for internal_table in ("llm_usage", "audit_logs"):
            res = client.get(f"/{internal_table}", params={"select": "id"})
            assert res.status_code in (401, 403) or res.json() == []

        # Server-only result tables must reject direct client INSERT.
        for ro_table, body in (
            (
                "extractions",
                {
                    "user_id": b["id"],
                    "source_type": "text",
                    "text_hash": "x",
                    "status": "needs_review",
                    "pipeline_version": "0.1.0",
                    "result": {},
                },
            ),
            (
                "postings",
                {"user_id": b["id"], "title": "Palsu", "requirements": {}},
            ),
            (
                "eligibility_runs",
                {
                    "user_id": b["id"],
                    "posting_id": post_id,
                    "profile_snapshot": {},
                    "engine_version": "e1",
                    "result": {"overall": "layak"},
                },
            ),
            (
                "practice_sessions",
                {
                    "user_id": b["id"],
                    "scenario": "wawancara",
                    "style": "ramah",
                },
            ),
        ):
            denied = client.post(f"/{ro_table}", json=body)
            assert denied.status_code in (401, 403), f"{ro_table} allowed insert: {denied.text}"

    # Anon client sees nothing on user tables.
    with httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
        timeout=20,
    ) as anon:
        for table in ("profiles", "postings", "applications", "practice_sessions", "llm_usage"):
            res = anon.get(f"/{table}", params={"select": "*"})
            assert res.status_code in (401, 403) or res.json() == []


def test_opportunity_feed_and_search_cache_rls_and_seed(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    """Batch G2.1 (MAT-27A / ADR 0016): curated seed >=30, active-only SELECT, server-only write."""
    a, _ = two_users
    suffix = secrets.token_hex(4)
    inactive_slug = f"test-inactive-{suffix}"
    expired_slug = f"test-expired-{suffix}"
    cache_hash = f"test-cache-{suffix}"

    with _service() as service:
        # Insert inactive & expired feed rows + expired cache row
        ins_inactive = service.post(
            "/rest/v1/opportunity_feed",
            headers={"Prefer": "return=representation"},
            json={
                "slug": inactive_slug,
                "title": "Hidden Inactive Intern",
                "company": "PT Uji",
                "domain": "teknologi",
                "source_platform": "Uji",
                "source_type": "community_optin",
                "description": "Tidak boleh tampil",
                "is_active": False,
            },
        )
        assert ins_inactive.status_code == 201, ins_inactive.text

        ins_expired = service.post(
            "/rest/v1/opportunity_feed",
            headers={"Prefer": "return=representation"},
            json={
                "slug": expired_slug,
                "title": "Hidden Expired Intern",
                "company": "PT Uji",
                "domain": "teknologi",
                "source_platform": "Uji",
                "source_type": "community_optin",
                "description": "Sudah lewat masa aktif",
                "is_active": True,
                "expires_at": "2020-01-01T00:00:00Z",
            },
        )
        assert ins_expired.status_code == 201, ins_expired.text

        ins_cache = service.post(
            "/rest/v1/opportunity_search_cache",
            headers={"Prefer": "return=representation"},
            json={
                "query_hash": cache_hash,
                "query_text": "magang ui ux",
                "items": [],
                "expires_at": "2020-01-01T00:00:00Z",
            },
        )
        assert ins_cache.status_code == 201, ins_cache.text

    # Authenticated user sees >= 30 curated active Indonesian internships, never inactive/expired,
    # and cannot mutate opportunity_feed or touch opportunity_search_cache.
    with _as(a["token"]) as client:
        curated = client.get(
            "/opportunity_feed",
            params={"source_type": "eq.curated", "select": "slug,domain,source_url"},
        )
        assert curated.status_code == 200, curated.text
        rows = curated.json()
        assert len(rows) >= 30
        assert all(str(r["source_url"]).startswith("https://") for r in rows)

        hidden = client.get(
            "/opportunity_feed",
            params={"slug": f"in.({inactive_slug},{expired_slug})", "select": "slug"},
        )
        assert hidden.status_code == 200
        assert hidden.json() == []

        forged_insert = client.post(
            "/opportunity_feed",
            json={
                "slug": f"forged-{suffix}",
                "title": "Spam",
                "company": "PT Spam",
                "domain": "teknologi",
                "source_platform": "Spam",
                "source_type": "community_optin",
                "description": "Tidak boleh masuk langsung dari klien",
            },
        )
        assert forged_insert.status_code in (401, 403), forged_insert.text

        cache_read = client.get("/opportunity_search_cache", params={"select": "id"})
        assert cache_read.status_code in (401, 403) or cache_read.json() == []

    # Anon user also reads curated active opportunities, cannot see hidden or cache, cannot write.
    with httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
        timeout=20,
    ) as anon:
        anon_curated = anon.get(
            "/opportunity_feed",
            params={"source_type": "eq.curated", "select": "slug"},
        )
        assert anon_curated.status_code == 200
        assert len(anon_curated.json()) >= 30

        anon_cache = anon.get("/opportunity_search_cache", params={"select": "id"})
        assert anon_cache.status_code in (401, 403) or anon_cache.json() == []

    # Verify purge_expired_data() cleans expired search cache and cleanup test rows.
    with _service() as service:
        purge = service.post("/rest/v1/rpc/purge_expired_data", json={})
        assert purge.status_code == 200, purge.text
        assert purge.json().get("search_cache_deleted", 0) >= 1
        service.delete(
            "/rest/v1/opportunity_feed",
            params={"slug": f"in.({inactive_slug},{expired_slug})"},
        )


def test_portfolios_rls_draft_private_published_public(
    two_users: tuple[dict[str, str], dict[str, str]],
) -> None:
    """Batch G3.1 (ADR 0017): portfolios draft stays private, published is public SELECT-only."""
    a, b = two_users
    suffix = secrets.token_hex(4)
    slug = f"mahasiswa-uji-{suffix}"

    # 1. Reserved or malformed slug must fail SQL check constraint
    with _as(a["token"]) as client:
        reserved = client.post(
            "/portfolios",
            json={"user_id": a["id"], "slug": "beranda", "display_name": "Uji"},
        )
        assert reserved.status_code == 400, reserved.text

        bad_slug = client.post(
            "/portfolios",
            json={"user_id": a["id"], "slug": "AB", "display_name": "Uji"},
        )
        assert bad_slug.status_code == 400, bad_slug.text

        # 2. Create draft portfolio (is_published defaults to false)
        created = client.post(
            "/portfolios",
            json={
                "user_id": a["id"],
                "slug": slug,
                "template_id": "editorial-atelier",
                "accent_theme": "terracotta",
                "display_name": "Nadia Putri",
                "headline": "Mahasiswa Desain Komunikasi Visual",
            },
        )
        assert created.status_code == 201, created.text
        row = created.json()[0]
        assert row["is_published"] is False
        assert row["privacy_flags"]["show_gpa"] is False
        assert row["privacy_flags"]["show_email"] is False
        assert row["layout_config"] == {}
        assert row["custom_blocks"] == []
        portfolio_id = row["id"]

        # 2b. Malformed JSONB shapes for layout_config/custom_blocks must fail check constraint
        bad_layout = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={"layout_config": ["not-an-object"]},
        )
        assert bad_layout.status_code == 400, bad_layout.text

        bad_blocks = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={"custom_blocks": {"not": "an-array"}},
        )
        assert bad_blocks.status_code == 400, bad_blocks.text

        # 2c. Owner can persist modular layout_config & custom_blocks
        modular_patch = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={
                "layout_config": {
                    "navbar_style": "floating-pill",
                    "font_pair": "warm-creative",
                    "corner_style": "soft",
                },
                "custom_blocks": [
                    {
                        "id": "blk-quote-1",
                        "kind": "quote-manifesto",
                        "eyebrow": "Prinsip",
                        "title": "Desain yang jelas mengurangi kebingungan.",
                        "body": "",
                        "align": "left",
                        "images": [],
                    }
                ],
            },
        )
        assert modular_patch.status_code in (200, 204), modular_patch.text

    # 3. Draft must be invisible to User B and anon, and B cannot forge or mutate A's portfolio
    with _as(b["token"]) as client:
        seen_by_b = client.get("/portfolios", params={"slug": f"eq.{slug}", "select": "id,slug"})
        assert seen_by_b.status_code == 200
        assert seen_by_b.json() == []

        forged = client.post(
            "/portfolios",
            json={"user_id": a["id"], "slug": f"forged-{suffix}", "display_name": "Palsu"},
        )
        assert forged.status_code == 403, forged.text

        tamper = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={"headline": "Diubah B"},
        )
        assert tamper.text in ("", "[]")

    with httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
        timeout=20,
    ) as anon:
        seen_by_anon = anon.get("/portfolios", params={"slug": f"eq.{slug}", "select": "id,slug"})
        assert seen_by_anon.status_code == 200
        assert seen_by_anon.json() == []

    # 4. User A publishes portfolio -> B and anon can read by slug, still cannot modify/delete
    with _as(a["token"]) as client:
        pub = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={"is_published": True},
        )
        assert pub.status_code in (200, 204), pub.text

    with _as(b["token"]) as client:
        seen_pub_b = client.get(
            "/portfolios",
            params={"slug": f"eq.{slug}", "select": "slug,display_name,is_published"},
        )
        assert seen_pub_b.status_code == 200
        assert len(seen_pub_b.json()) == 1
        assert seen_pub_b.json()[0]["display_name"] == "Nadia Putri"

        del_attempt = client.delete("/portfolios", params={"id": f"eq.{portfolio_id}"})
        assert del_attempt.text in ("", "[]")

    with httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
        timeout=20,
    ) as anon:
        seen_pub_anon = anon.get(
            "/portfolios",
            params={
                "slug": f"eq.{slug}",
                "select": "slug,template_id,is_published,layout_config,custom_blocks",
            },
        )
        assert seen_pub_anon.status_code == 200
        assert len(seen_pub_anon.json()) == 1
        assert seen_pub_anon.json()[0]["template_id"] == "editorial-atelier"
        assert seen_pub_anon.json()[0]["layout_config"]["font_pair"] == "warm-creative"
        assert len(seen_pub_anon.json()[0]["custom_blocks"]) == 1

    # 5. User A unpublishes -> immediately hidden from anon again, then cleans up
    with _as(a["token"]) as client:
        unpub = client.patch(
            "/portfolios",
            params={"id": f"eq.{portfolio_id}"},
            json={"is_published": False},
        )
        assert unpub.status_code in (200, 204), unpub.text

    with httpx.Client(
        base_url=f"{SUPABASE_URL}/rest/v1",
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
        timeout=20,
    ) as anon:
        hidden_again = anon.get("/portfolios", params={"slug": f"eq.{slug}", "select": "id"})
        assert hidden_again.status_code == 200
        assert hidden_again.json() == []

    with _as(a["token"]) as client:
        cleanup = client.delete("/portfolios", params={"id": f"eq.{portfolio_id}"})
        assert cleanup.status_code in (200, 204), cleanup.text

