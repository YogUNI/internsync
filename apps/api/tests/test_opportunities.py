"""Tests for GET /v1/opportunities, deterministic matching, and Google CSE cache (G2.2)."""

from __future__ import annotations

import uuid
from typing import Any, cast

import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import SupabaseAdmin
from app.deps import Principal, optional_current_user
from app.errors import register_exception_handlers
from app.opportunities_service import OpportunitiesService, cse_item_to_record
from app.routers import opportunities as opp_router

USER_ID = uuid.UUID("11111111-2222-3333-4444-555555555555")


def _feed_rows() -> list[dict[str, Any]]:
    return [
        {
            "id": "feed-1",
            "slug": "curated-telkom-se",
            "title": "Software Engineer Intern",
            "company": "PT Telkom Indonesia",
            "domain": "teknologi",
            "location": "Jakarta",
            "work_mode": "hybrid",
            "program_type": "program_resmi",
            "min_semester": 5,
            "min_gpa": 3.0,
            "duration_months": 6.0,
            "majors": ["teknik informatika", "rekayasa perangkat lunak"],
            "skills": ["react", "typescript", "git"],
            "required_documents": ["cv", "transkrip"],
            "deadline": None,
            "source_platform": "Magenta BUMN",
            "source_url": "https://magenta.bumn.go.id/",
            "source_type": "curated",
            "description": "Pengembangan web React dan TypeScript.",
            "is_active": True,
            "expires_at": None,
        },
        {
            "id": "feed-2",
            "slug": "curated-paragon-mkt",
            "title": "Digital Marketing Intern",
            "company": "ParagonCorp",
            "domain": "pemasaran",
            "location": "Jakarta Selatan",
            "work_mode": "remote",
            "program_type": "mandiri",
            "min_semester": 5,
            "min_gpa": 3.0,
            "duration_months": 6.0,
            "majors": ["ilmu komunikasi", "pemasaran", "manajemen"],
            "skills": ["digital marketing", "copywriting", "canva"],
            "required_documents": ["cv", "portofolio"],
            "deadline": None,
            "source_platform": "Karir Resmi",
            "source_url": "https://career.paragon-innovation.com/",
            "source_type": "curated",
            "description": "Kampanye media sosial dan copywriting.",
            "is_active": True,
            "expires_at": None,
        },
    ]


class _FakeAdmin:
    def __init__(
        self,
        *,
        profile: dict[str, Any] | None = None,
        feed: list[dict[str, Any]] | None = None,
        cached_row: dict[str, Any] | None = None,
    ) -> None:
        self.profile = profile
        self.feed = feed if feed is not None else _feed_rows()
        self.cached_row = cached_row
        self.upserts: list[tuple[str, list[dict[str, Any]], str]] = []

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        del params, limit
        if table == "opportunity_feed":
            return list(self.feed)
        return []

    async def select_one(
        self, table: str, *, params: dict[str, str]
    ) -> dict[str, Any] | None:
        del params
        if table == "profiles":
            return self.profile
        if table == "opportunity_search_cache":
            return self.cached_row
        return None

    async def upsert(
        self, table: str, rows: list[dict[str, Any]], *, on_conflict: str
    ) -> list[dict[str, Any]]:
        self.upserts.append((table, rows, on_conflict))
        return rows


class _FakeCseClient:
    def __init__(
        self,
        items: list[dict[str, Any]] | None = None,
        *,
        error: Exception | None = None,
    ) -> None:
        self.items = items or []
        self.error = error
        self.queries: list[str] = []

    async def search(self, query: str, *, num: int = 8) -> list[dict[str, Any]]:
        del num
        self.queries.append(query)
        if self.error is not None:
            raise self.error
        return list(self.items)

    async def aclose(self) -> None:
        return None


def _build_app(
    principal: Principal,
    service: OpportunitiesService,
) -> FastAPI:
    app = FastAPI()
    register_exception_handlers(app)
    app.state.opportunities_service = service
    app.include_router(opp_router.router, prefix="/v1")

    def _principal(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[optional_current_user] = _principal
    return app


def test_list_opportunities_ranks_by_student_profile_deterministically() -> None:
    admin = _FakeAdmin(
        profile={
            "program_name": "Ilmu Komunikasi",
            "semester": 6,
            "gpa": 3.5,
            "interests": ["pemasaran digital"],
            "skills": ["copywriting", "canva", "digital marketing"],
            "documents_owned": ["cv", "portofolio"],
            "final_year": False,
        }
    )
    svc = OpportunitiesService(
        settings=Settings(),
        admin=cast(SupabaseAdmin, admin),
        cse_client=None,
    )
    app = _build_app(Principal(kind="user", user_id=USER_ID), svc)

    with TestClient(app) as client:
        res = client.get("/v1/opportunities")

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["profile_applied"] is True
    assert body["google_cse_active"] is False
    assert body["total"] == 2
    assert body["items"][0]["slug"] == "curated-paragon-mkt"
    assert body["items"][0]["match"]["label"] == "sangat_cocok"
    assert body["items"][0]["match"]["score"] >= 85
    assert len(body["radar_links"]) == 6


def test_list_opportunities_works_for_guests_without_profile() -> None:
    admin = _FakeAdmin(profile=None)
    svc = OpportunitiesService(
        settings=Settings(),
        admin=cast(SupabaseAdmin, admin),
        cse_client=None,
    )
    app = _build_app(Principal(kind="guest"), svc)

    with TestClient(app) as client:
        res = client.get("/v1/opportunities?domain=teknologi")

    assert res.status_code == 200
    body = res.json()
    assert body["profile_applied"] is False
    assert body["total"] == 1
    assert body["items"][0]["slug"] == "curated-telkom-se"
    assert body["items"][0]["match"] is None
    assert len(body["radar_links"]) == 6


def test_google_cse_cache_miss_writes_cache_and_never_sends_profile_pii() -> None:
    admin = _FakeAdmin(
        profile={
            "program_name": "Teknik Informatika",
            "semester": 6,
            "gpa": 3.88,
            "interests": ["ui ux"],
            "skills": ["figma"],
            "documents_owned": ["cv"],
            "final_year": False,
        },
        cached_row=None,
    )
    cse = _FakeCseClient(
        items=[
            {
                "title": "UI/UX Designer Intern - Studio Nusantara | Glints",
                "link": "https://glints.com/id/opportunities/jobs/ui-ux-intern-123",
                "snippet": "Magang UI/UX Designer hybrid Jakarta, hubungi 081234567890.",
            }
        ]
    )
    svc = OpportunitiesService(
        settings=Settings(google_cse_cache_ttl_hours=8),
        admin=cast(SupabaseAdmin, admin),
        cse_client=cse,
    )
    app = _build_app(Principal(kind="user", user_id=USER_ID), svc)

    with TestClient(app) as client:
        res = client.get("/v1/opportunities?q=ui+ux+remote")

    assert res.status_code == 200
    body = res.json()
    assert body["google_cse_active"] is True
    assert body["from_cache"] is False
    assert len(cse.queries) == 1
    # Profile PII (GPA, user id, etc.) must NEVER be sent to Google CSE
    assert "3.88" not in cse.queries[0]
    assert str(USER_ID) not in cse.queries[0]
    assert any(item["source_type"] == "google_cse" for item in body["items"])
    # Phone PII in CSE snippet must be redacted
    cse_item = next(i for i in body["items"] if i["source_type"] == "google_cse")
    assert "081234567890" not in cse_item["description"]
    # Cache row written cleanly
    assert len(admin.upserts) == 1
    assert admin.upserts[0][0] == "opportunity_search_cache"


def test_google_cse_cache_hit_skips_external_http_call() -> None:
    admin = _FakeAdmin(
        cached_row={
            "items": [
                {
                    "id": "cse-cached-1",
                    "slug": "cse-cached-1",
                    "title": "Data Analyst Intern",
                    "company": "Dealls Partner",
                    "domain": "data",
                    "location": "Jakarta",
                    "work_mode": "remote",
                    "program_type": "mandiri",
                    "majors": [],
                    "skills": [],
                    "required_documents": ["cv"],
                    "deadline": None,
                    "source_platform": "Dealls",
                    "source_url": "https://dealls.com/loker/data-analyst-intern",
                    "source_type": "google_cse",
                    "description": "Magang Data Analyst remote.",
                }
            ]
        }
    )
    cse = _FakeCseClient(items=[])
    svc = OpportunitiesService(
        settings=Settings(),
        admin=cast(SupabaseAdmin, admin),
        cse_client=cse,
    )
    app = _build_app(Principal(kind="guest"), svc)

    with TestClient(app) as client:
        res = client.get("/v1/opportunities?q=data+analyst")

    assert res.status_code == 200
    body = res.json()
    assert body["from_cache"] is True
    assert cse.queries == []
    assert any(item["slug"] == "cse-cached-1" for item in body["items"])


def test_google_cse_error_degrades_gracefully_to_curated_feed() -> None:
    admin = _FakeAdmin()
    cse = _FakeCseClient(error=httpx.ConnectTimeout("timeout"))
    svc = OpportunitiesService(
        settings=Settings(),
        admin=cast(SupabaseAdmin, admin),
        cse_client=cse,
    )
    app = _build_app(Principal(kind="guest"), svc)

    with TestClient(app) as client:
        res = client.get("/v1/opportunities?q=marketing")

    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 1
    assert body["items"][0]["slug"] == "curated-paragon-mkt"


def test_cse_item_to_record_rejects_non_http_links() -> None:
    assert (
        cse_item_to_record(
            {"title": "XSS", "link": "javascript:alert(1)", "snippet": "bad"}
        )
        is None
    )
