"""Security, authorization, CRUD, telemetry, and Zero-PII contract tests for `/v1/admin/*`."""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from typing import Any

import httpx
import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from internsync_ai.models import Field, JobRequirements

from app.admin_service import (
    AdminService,
    _infer_domain,
    _pretty_term,
    _safe_model_folder_name,
    _sanitize_location,
)
from app.config import Settings, get_settings
from app.errors import register_exception_handlers
from app.extraction_service import ExtractionOutcome
from app.ratelimit import limiter
from app.routers import admin as admin_router
from app.routers import announcements as announcements_router
from app.routers import presence as presence_router
from app.routers.presence import normalize_route_group

JWT_SECRET = "test-jwt-secret-for-admin-verification-32-bytes"
ADMIN_USER_ID = str(uuid.UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"))
STUDENT_USER_ID = str(uuid.UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"))
OPP_ID_1 = str(uuid.UUID("11111111-1111-1111-1111-111111111111"))
OPP_ID_2 = str(uuid.UUID("22222222-2222-2222-2222-222222222222"))

FORBIDDEN_PII_AND_SECRET_KEYS = {
    "email",
    "user_id",
    "display_name",
    "university_name",
    "program_name",
    "gpa",
    "source_text",
    "profile_snapshot",
    "notes",
    "api_key",
    "api_keys",
    "llm_api_key",
    "llm_api_keys",
    "service_role",
    "supabase_service_role_key",
    "jwt_secret",
    "database_url",
}

TEST_SECRETS = [
    "super-secret-service-role-token",
    "super-secret-llm-key-1",
    "super-secret-llm-key-2",
    "super-secret-llm-key-3",
    JWT_SECRET,
    "yoga@internsync.id",
    "budi.rahasia@kampus.ac.id",
    "081234567890",
    "../../ml/artifacts",
]


def _make_token(
    *,
    sub: str,
    app_metadata: dict[str, Any] | None = None,
    user_metadata: dict[str, Any] | None = None,
    email: str = "mahasiswa@kampus.ac.id",
) -> str:
    payload: dict[str, Any] = {
        "sub": sub,
        "aud": "authenticated",
        "email": email,
        "app_metadata": app_metadata or {},
        "user_metadata": user_metadata or {},
    }
    return str(jwt.encode(payload, JWT_SECRET, algorithm="HS256"))


def _make_guest_ticket() -> str:
    payload = {"aud": "guest-extraction", "jti": "guest-1"}
    return str(jwt.encode(payload, "guest-secret-32-bytes-minimum-key", algorithm="HS256"))


def _admin_headers() -> dict[str, str]:
    token = _make_token(
        sub=ADMIN_USER_ID,
        app_metadata={"role": "admin"},
        email="yoga@internsync.id",
    )
    return {"Authorization": f"Bearer {token}"}


class FakeExtractionService:
    """Stateless extraction stub verifying save=False & user_id=None."""

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def create(self, request: Any, *, user_id: uuid.UUID | None) -> ExtractionOutcome:
        self.calls.append(
            {
                "source_type": request.source_type,
                "save": request.save,
                "user_id": user_id,
            }
        )
        req = JobRequirements(
            position=Field(value="Data Analyst Intern", status="ditemukan"),
            company=Field(value="PT Nusantara Analitika", status="ditemukan"),
            location=Field(value="Jakarta Selatan", status="ditemukan"),
            work_mode=Field(value="hybrid", status="ditemukan"),
            program_type=Field(value="mandiri", status="ditemukan"),
            min_semester=Field(value=5, status="ditemukan"),
            min_gpa=Field(value=3.25, status="ditemukan"),
            duration_months=Field(value=6, status="ditemukan"),
            accepted_majors=Field(value=["Statistika", "Informatika"], status="ditemukan"),
            required_skills=Field(value=["SQL", "Python"], status="ditemukan"),
            preferred_skills=Field(value=["Tableau", "SQL"], status="ditemukan"),
            required_documents=Field(value=["cv", "transkrip"], status="ditemukan"),
            deadline=Field(value="2027-02-20", status="ditemukan"),
        )
        return ExtractionOutcome(
            id=uuid.UUID(int=0),
            status="needs_review",
            pipeline_version="0.3.0-cascade",
            cost_usd=0.0,
            latency_ms=42,
            result=req.model_dump(mode="json"),
            from_cache=False,
            degraded=False,
            extracted_text="Dicari Data Analyst Intern untuk tim analitik.",
        )


class FakeAdminDb:
    """In-memory PostgREST & RPC stub for AdminService tests."""

    def __init__(self) -> None:
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        next_month = (date.today() + timedelta(days=30)).isoformat()
        self.opportunities: list[dict[str, Any]] = [
            {
                "id": OPP_ID_1,
                "slug": "alpha-frontend-intern",
                "title": "Frontend Intern",
                "company": "PT Alpha",
                "domain": "teknologi",
                "location": "Jakarta",
                "work_mode": "remote",
                "program_type": "mandiri",
                "min_semester": 5,
                "min_gpa": 3.0,
                "duration_months": 6,
                "majors": ["Informatika"],
                "skills": ["React", "TypeScript"],
                "required_documents": ["cv"],
                "deadline": next_month,
                "source_platform": "Portal Resmi",
                "source_url": "https://example.com/alpha",
                "source_type": "curated",
                "description": "Magang frontend React.",
                "is_active": True,
                "updated_at": "2026-12-31T01:00:00Z",
            },
            {
                "id": OPP_ID_2,
                "slug": "beta-expired-intern",
                "title": "Marketing Intern",
                "company": "PT Beta",
                "domain": "pemasaran",
                "location": "Bandung",
                "work_mode": "onsite",
                "program_type": "mandiri",
                "min_semester": 4,
                "min_gpa": None,
                "duration_months": 3,
                "majors": ["Ilmu Komunikasi"],
                "skills": ["Copywriting"],
                "required_documents": ["cv"],
                "deadline": yesterday,
                "source_platform": "Glints",
                "source_url": "https://glints.com/beta",
                "source_type": "curated",
                "description": "Magang pemasaran digital.",
                "is_active": True,
                "updated_at": "2026-12-30T01:00:00Z",
            },
        ]
        self.feedback: list[dict[str, Any]] = [
            {
                "id": "fb-1",
                "target_type": "assistant",
                "helpful": True,
                "note": "Jawabannya enak dibaca",
                "created_at": "2026-12-31T05:00:00Z",
            },
            {
                "id": "fb-2",
                "target_type": "extraction",
                "helpful": False,
                "note": "Tolong hubungi saya di budi.rahasia@kampus.ac.id atau 081234567890",
                "created_at": "2026-12-31T04:00:00Z",
            },
        ]
        self.cache_rows: list[dict[str, Any]] = [
            {"cache_key": "k-expired-1", "expires_at": "2025-01-01T00:00:00Z"},
            {"cache_key": "k-expired-2", "expires_at": "2025-01-02T00:00:00Z"},
        ]
        self.announcements: list[dict[str, Any]] = []
        self.reminders: list[dict[str, Any]] = [
            {
                "id": "rem-future-failed",
                "sent_at": None,
                "error": "SMTP timeout",
                "send_on": (date.today() + timedelta(days=1)).isoformat(),
            },
            {
                "id": "rem-past-failed",
                "sent_at": None,
                "error": "Old bounce",
                "send_on": (date.today() - timedelta(days=2)).isoformat(),
            },
            {
                "id": "rem-sent",
                "sent_at": "2026-12-30T08:00:00Z",
                "error": None,
                "send_on": date.today().isoformat(),
            },
        ]
        self.auth_users: list[dict[str, Any]] = [
            {
                "id": ADMIN_USER_ID,
                "email": "admin@internsync.id",
                "created_at": "2026-12-01T00:00:00Z",
                "last_sign_in_at": "2026-12-31T10:00:00Z",
                "app_metadata": {"role": "admin"},
            },
            {
                "id": str(uuid.UUID("cccccccc-cccc-cccc-cccc-cccccccccccc")),
                "email": "kurator@internsync.id",
                "created_at": "2026-12-10T00:00:00Z",
                "last_sign_in_at": "2026-12-31T09:00:00Z",
                "app_metadata": {"role": "admin"},
            },
            {
                "id": STUDENT_USER_ID,
                "email": "budi.rahasia@kampus.ac.id",
                "created_at": "2026-12-15T00:00:00Z",
                "last_sign_in_at": "2026-12-31T08:00:00Z",
                "app_metadata": {},
            },
        ]
        self.audit_logs: list[dict[str, Any]] = [
            {
                "id": 1,
                "action": "admin.opportunity.create",
                "meta": {"slug": "alpha-frontend-intern"},
                "created_at": "2026-12-31T01:00:00Z",
            }
        ]
        self.active_presence: dict[str, dict[str, Any]] = {}
        self.rpc_calls: list[tuple[str, dict[str, Any]]] = []

    def _presence_summary(self) -> dict[str, Any]:
        rows = list(self.active_presence.values())
        logged_fps = {
            r["actor_fingerprint"]
            for r in rows
            if r["is_authenticated"] and r["actor_fingerprint"]
        }
        guests = sum(1 for r in rows if not r["is_authenticated"])
        by_page: dict[str, set[str]] = {}
        for r in rows:
            rg = r["route_group"]
            actor = r["actor_fingerprint"] or r["session_key"]
            by_page.setdefault(rg, set()).add(actor)
        active_pages = [
            {"route_group": rg, "count": len(actors)}
            for rg, actors in sorted(
                by_page.items(), key=lambda kv: (-len(kv[1]), kv[0])
            )
        ]
        return {
            "online_total": len(logged_fps) + guests,
            "online_logged_in": len(logged_fps),
            "online_guests": guests,
            "active_tabs": len(rows),
            "window_seconds": 90,
            "active_pages": active_pages,
            "measured_at": "2027-01-01T17:00:00+00:00",
        }

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        self.rpc_calls.append((fn, params))
        if fn == "upsert_active_presence":
            self.active_presence[params["p_session_key"]] = {
                "session_key": params["p_session_key"],
                "actor_fingerprint": params.get("p_actor_fingerprint"),
                "is_authenticated": bool(params.get("p_is_authenticated")),
                "route_group": str(params.get("p_route_group") or "/"),
            }
            return None
        if fn == "delete_active_presence":
            self.active_presence.pop(params["p_session_key"], None)
            return None
        if fn == "admin_live_presence_summary":
            return self._presence_summary()
        if fn == "admin_growth_metrics":
            months = int(params.get("p_months") or 6)
            return {
                "months": months,
                "kpis": {
                    "total_users": 24,
                    "new_users_this_month": 8,
                    "new_users_prev_month": 5,
                    "mom_growth_pct": 60.0,
                    "new_users_7d": 4,
                    "new_users_30d": 11,
                    "dau": 6,
                    "wau": 14,
                    "mau": 19,
                    "returning_users_30d": 12,
                    "onboarding_completed": 18,
                    "onboarding_rate_pct": 75.0,
                },
                "monthly_series": [
                    {
                        "month": "2026-12",
                        "new_users": 5,
                        "cumulative_users": 16,
                        "active_users": 12,
                        "extractions": 28,
                        "eligibility_runs": 22,
                        "applications_applied": 9,
                        "practice_sessions": 7,
                        "portfolios_published": 4,
                        "llm_cost_usd": 0.145,
                    },
                    {
                        "month": "2027-01",
                        "new_users": 8,
                        "cumulative_users": 24,
                        "active_users": 19,
                        "extractions": 42,
                        "eligibility_runs": 34,
                        "applications_applied": 14,
                        "practice_sessions": 11,
                        "portfolios_published": 6,
                        "llm_cost_usd": 0.212,
                    },
                ],
                "application_pipeline": {
                    "total": 20,
                    "saved": 3,
                    "preparing": 5,
                    "ready": 3,
                    "applied": 4,
                    "interview": 3,
                    "result": 1,
                    "withdrawn": 1,
                },
                "demographics": {
                    "profiles_with_program": 18,
                    "top_programs": [
                        {"program": "teknik informatika", "count": 10, "pct": 55.6},
                        {"program": "sistem informasi", "count": 8, "pct": 44.4},
                    ],
                    "semester_buckets": [
                        {"bucket": "Semester 1-2", "count": 2},
                        {"bucket": "Semester 3-4", "count": 5},
                        {"bucket": "Semester 5-6", "count": 11},
                        {"bucket": "Semester 7-8", "count": 4},
                        {"bucket": "Semester 9+", "count": 0},
                        {"bucket": "Belum diisi", "count": 2},
                    ],
                    "top_skills": [
                        {"skill": "sql", "count": 12},
                        {"skill": "ui/ux", "count": 9},
                        {"skill": "python", "count": 14},
                    ],
                    "interest_counts": [
                        {"interest": "desain ui/ux", "count": 9},
                        {"interest": "analisis data", "count": 6},
                        {"interest": "pengembangan web", "count": 5},
                    ],
                    "active_opportunities_by_domain": {
                        "desain": 2,
                        "data": 4,
                        "teknologi": 6,
                        "hukum": 2,
                    },
                },
                "live_presence": self._presence_summary(),
            }
        if fn == "admin_overview_metrics":
            return {
                "total_users": 24,
                "new_users_this_month": 8,
                "mau_30d": 19,
                "onboarding_rate_pct": 75.0,
                "live_presence": self._presence_summary(),
                "extractions_total": 42,
                "extractions_7d": 18,
                "extractions_confirmed": 29,
                "postings_total": 29,
                "opportunities_active": 34,
                "opportunities_expired": 2,
                "opportunities_archived": 1,
                "llm_spent_today_usd": 0.0412,
                "feedback_total": 24,
                "feedback_helpful": 21,
                "funnel_applied": 14,
                "funnel_practice": 11,
                "eligibility_distribution": {
                    "memenuhi": 12,
                    "perlu_dicek": 10,
                    "belum_memenuhi": 5,
                    "total": 27,
                },
                "portfolio_adoption": {
                    "total": 10,
                    "published": 6,
                    "draft": 4,
                    "by_template": {
                        "editorial-atelier": 4,
                        "studio-grid": 3,
                        "midnight-craft": 3,
                    },
                },
            }
        if fn == "admin_ai_telemetry":
            return {
                "days": params.get("p_days", 14),
                "daily_usage": [
                    {
                        "date": "2026-12-31",
                        "cost_usd": 0.0412,
                        "input_tokens": 12000,
                        "output_tokens": 3500,
                        "requests": 14,
                    }
                ],
                "usage_by_kind": [
                    {
                        "kind": "dialog",
                        "requests": 10,
                        "input_tokens": 9000,
                        "output_tokens": 2500,
                        "cost_usd": 0.025,
                    }
                ],
                "usage_by_model": [
                    {"model": "gemini-2.5-flash", "requests": 14, "cost_usd": 0.0412}
                ],
                "extraction_perf": {
                    "total_count": 42,
                    "avg_latency_ms": 620,
                    "p95_latency_ms": 1840,
                    "failure_rate_pct": 2.4,
                    "by_source_type": {"text": 30, "url": 9, "image": 3},
                    "by_status": {"confirmed": 29, "needs_review": 12, "failed": 1},
                    "top_errors": [{"error_code": "link_unreadable", "count": 1}],
                },
                "field_corrections_total": 10,
                "field_corrections": [{"field": "deadline", "count": 4, "pct": 40.0}],
                "practice_stats": {
                    "total_sessions": 11,
                    "completed_sessions": 9,
                    "avg_duration_min": 6.5,
                    "by_scenario": {"wawancara": 10, "presentasi": 1, "sidang": 0},
                    "by_style": {"ramah": 4, "standar": 5, "tegas": 2},
                },
            }
        if fn == "admin_operations_summary":
            return {
                "reminders": {
                    "scheduled": 5,
                    "sent": 12,
                    "failed": 1,
                    "by_kind": {"d7": 6, "d3": 6, "d1": 6},
                    "recent_errors": [
                        {
                            "kind": "d3",
                            "send_on": "2026-12-30",
                            "error": "SMTP bounce for budi.rahasia@kampus.ac.id",
                        }
                    ],
                },
                "search_cache": {
                    "total_entries": 4,
                    "active_entries": 2,
                    "expired_entries": len(self.cache_rows),
                },
            }
        return {}

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        if table == "opportunity_feed":
            rows = list(self.opportunities)
            if "id" in params:
                wanted = params["id"].removeprefix("eq.")
                rows = [r for r in rows if r["id"] == wanted]
            if "slug" in params:
                wanted = params["slug"].removeprefix("eq.")
                rows = [r for r in rows if r["slug"] == wanted]
            if "is_active" in params:
                want_active = params["is_active"] == "eq.true"
                rows = [r for r in rows if bool(r.get("is_active")) == want_active]
            return rows[:limit] if limit else rows
        if table == "feedback":
            return list(self.feedback)[:limit] if limit else list(self.feedback)
        if table == "audit_logs":
            return list(self.audit_logs)[:limit] if limit else list(self.audit_logs)
        if table == "opportunity_search_cache":
            assert params.get("select") != "cache_key", "B-01 regression: cache_key does not exist!"
            return list(self.cache_rows)
        if table == "reminders":
            rem_rows = list(self.reminders)
            if params.get("sent_at") == "is.null":
                rem_rows = [r for r in rem_rows if r.get("sent_at") is None]
            if params.get("error") == "not.is.null":
                rem_rows = [r for r in rem_rows if r.get("error") is not None]
            return rem_rows[:limit] if limit else rem_rows
        if table == "site_announcements":
            rows = list(self.announcements)
            if "id" in params:
                wanted = params["id"].removeprefix("eq.")
                rows = [r for r in rows if r["id"] == wanted]
            if "is_active" in params:
                want_active = params["is_active"] == "eq.true"
                rows = [r for r in rows if bool(r.get("is_active")) == want_active]
            return rows[:limit] if limit else rows
        return []

    async def select_one(
        self, table: str, *, params: dict[str, str]
    ) -> dict[str, Any] | None:
        rows = await self.select(table, params=params, limit=1)
        return rows[0] if rows else None

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        created: list[dict[str, Any]] = []
        for row in rows:
            copy = {"id": str(uuid.uuid4()), **row}
            if table == "opportunity_feed":
                self.opportunities.insert(0, copy)
            elif table == "site_announcements":
                self.announcements.insert(0, copy)
            created.append(copy)
        return created

    async def update(
        self, table: str, *, params: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        if table == "site_announcements":
            matched_ann: list[dict[str, Any]] = []
            for row in self.announcements:
                if "id" in params and row["id"] != params["id"].removeprefix("eq."):
                    continue
                row.update(values)
                matched_ann.append(dict(row))
            return matched_ann
        if table == "reminders":
            matched_rem: list[dict[str, Any]] = []
            for row in self.reminders:
                if "id" in params and row["id"] != params["id"].removeprefix("eq."):
                    continue
                if params.get("sent_at") == "is.null" and row.get("sent_at") is not None:
                    continue
                if params.get("error") == "not.is.null" and row.get("error") is None:
                    continue
                if "send_on" in params and params["send_on"].startswith("gte."):
                    cutoff = params["send_on"].removeprefix("gte.")
                    if str(row.get("send_on") or "") < cutoff:
                        continue
                row.update(values)
                matched_rem.append(dict(row))
            return matched_rem
        if table != "opportunity_feed":
            return []
        matched: list[dict[str, Any]] = []
        for row in self.opportunities:
            if "id" in params and row["id"] != params["id"].removeprefix("eq."):
                continue
            if "is_active" in params:
                want_active = params["is_active"] == "eq.true"
                if bool(row.get("is_active")) != want_active:
                    continue
            if "deadline" in params and params["deadline"].startswith("lt."):
                cutoff = params["deadline"].removeprefix("lt.")
                dl = row.get("deadline")
                if not dl or str(dl) >= cutoff:
                    continue
            if "expires_at" in params and params["expires_at"].startswith("lte."):
                cutoff_exp = params["expires_at"].removeprefix("lte.")
                exp = row.get("expires_at")
                if not exp or str(exp) > cutoff_exp:
                    continue
            row.update(values)
            matched.append(dict(row))
        return matched

    async def delete(self, table: str, *, params: dict[str, str]) -> None:
        if table == "opportunity_feed" and "id" in params:
            wanted = params["id"].removeprefix("eq.")
            self.opportunities = [r for r in self.opportunities if r["id"] != wanted]
        elif table == "opportunity_search_cache":
            self.cache_rows = []
        elif table == "site_announcements" and "id" in params:
            wanted = params["id"].removeprefix("eq.")
            self.announcements = [r for r in self.announcements if r["id"] != wanted]

    async def list_auth_users(
        self, *, page: int = 1, per_page: int = 200
    ) -> list[dict[str, Any]]:
        if page > 1:
            return []
        return list(self.auth_users)[:per_page]

    async def update_auth_user_app_metadata(
        self, user_id: uuid.UUID, app_metadata: dict[str, Any]
    ) -> dict[str, Any]:
        target = str(user_id)
        for user in self.auth_users:
            if user["id"] == target:
                user["app_metadata"] = dict(app_metadata)
                return dict(user)
        return {}

    async def record_audit(
        self,
        *,
        user_id: uuid.UUID | None,
        action: str,
        meta: dict[str, Any] | None = None,
    ) -> None:
        self.audit_logs.insert(
            0,
            {
                "id": len(self.audit_logs) + 1,
                "action": action,
                "meta": meta or {},
                "created_at": "2026-12-31T08:00:00Z",
            },
        )


def _test_settings() -> Settings:
    return Settings(
        supabase_url="https://example.supabase.co",
        supabase_service_role_key="super-secret-service-role-token",
        supabase_jwks_url="",
        supabase_jwt_secret=JWT_SECRET,
        guest_ticket_secret="guest-secret-32-bytes-minimum-key",
        llm_provider="gemini",
        llm_api_key="super-secret-llm-key-1",
        llm_api_keys="super-secret-llm-key-2,super-secret-llm-key-3",
        llm_model_extract="gemini-2.5-flash",
        llm_model_dialog="gemini-2.5-flash",
        llm_daily_budget_usd=2.0,
        ner_model_path="../../ml/artifacts/ner_indobert_v2/onnx_int8",
        assistant_model_path="../../ml/artifacts/assistant_tier_c/onnx_int8",
        email_provider="resend",
    )


def _build_app(
    db: FakeAdminDb | None = None,
    link_check_transport: httpx.AsyncBaseTransport | None = None,
) -> tuple[FastAPI, FakeAdminDb, FakeExtractionService]:
    fake_db = db or FakeAdminDb()
    fake_extract = FakeExtractionService()
    settings = _test_settings()
    app = FastAPI()
    app.state.limiter = limiter
    app.state.settings = settings
    app.state.admin = fake_db
    app.state.admin_service = AdminService(
        settings=settings,
        admin=fake_db,  # type: ignore[arg-type]
        ner_model=object(),
        assistant_router=object(),
        llm_client=object(),
        extraction_service=fake_extract,  # type: ignore[arg-type]
        link_check_transport=link_check_transport,
    )
    register_exception_handlers(app)
    app.dependency_overrides[get_settings] = lambda: settings
    app.include_router(admin_router.router, prefix="/v1")
    app.include_router(announcements_router.router, prefix="/v1")
    app.include_router(presence_router.router, prefix="/v1")
    return app, fake_db, fake_extract


def _assert_zero_pii_and_secrets(payload: Any, *, path: str = "$") -> None:
    if isinstance(payload, dict):
        for key, value in payload.items():
            lowered = str(key).lower()
            assert lowered not in FORBIDDEN_PII_AND_SECRET_KEYS, (
                f"Forbidden PII/secret key '{key}' found at {path}.{key}"
            )
            _assert_zero_pii_and_secrets(value, path=f"{path}.{key}")
    elif isinstance(payload, list):
        for idx, item in enumerate(payload):
            _assert_zero_pii_and_secrets(item, path=f"{path}[{idx}]")
    elif isinstance(payload, str):
        for secret in TEST_SECRETS:
            assert secret not in payload, f"Secret/PII leaked at {path}: {payload}"
        assert "@" not in payload, f"Unredacted email leaked at {path}: {payload}"


def test_admin_overview_requires_authentication() -> None:
    app, _, _ = _build_app()
    with TestClient(app) as client:
        res = client.get("/v1/admin/overview")
    assert res.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        _make_token(sub=STUDENT_USER_ID, app_metadata={}),
        _make_token(sub=STUDENT_USER_ID, app_metadata={"role": "student"}),
        _make_token(
            sub=STUDENT_USER_ID,
            app_metadata={},
            user_metadata={"role": "admin"},
        ),
        _make_guest_ticket(),
    ],
)
def test_admin_overview_rejects_non_admin_and_spoofed_user_metadata(token: str) -> None:
    app, fake_db, _ = _build_app()
    with TestClient(app) as client:
        res = client.get(
            "/v1/admin/overview",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert res.status_code == 403
    assert res.json()["code"] == "forbidden"
    assert fake_db.rpc_calls == []


def test_admin_overview_returns_live_kpis_runtime_health_and_zero_pii() -> None:
    app, fake_db, _ = _build_app()
    with TestClient(app) as client:
        res = client.get("/v1/admin/overview", headers=_admin_headers())

    assert res.status_code == 200, res.text
    body = res.json()
    assert fake_db.rpc_calls == [("admin_overview_metrics", {})]
    assert body["kpis"]["extractions_total"] == 42
    assert body["kpis"]["confirm_rate_pct"] == 69.0
    assert body["kpis"]["llm_budget_pct"] == 2.1
    assert body["runtime_health"]["ner_model_name"] == "ner_indobert_v2"
    assert body["runtime_health"]["llm_key_count"] == 3
    _assert_zero_pii_and_secrets(body)


def test_admin_opportunities_crud_archive_expired_and_validation() -> None:
    app, fake_db, _ = _build_app()
    with TestClient(app) as client:
        # List all + counts
        res = client.get("/v1/admin/opportunities", headers=_admin_headers())
        assert res.status_code == 200
        body = res.json()
        assert body["counts"] == {"all": 2, "active": 1, "expired": 1, "archived": 0}
        _assert_zero_pii_and_secrets(body)

        # Reject unsafe javascript: URL and GPA > 4.0
        bad = client.post(
            "/v1/admin/opportunities",
            headers=_admin_headers(),
            json={
                "title": "Test Intern",
                "company": "PT Test",
                "domain": "teknologi",
                "source_url": "javascript:alert(1)",
                "min_gpa": 4.5,
                "description": "Deskripsi lowongan magang uji coba.",
            },
        )
        assert bad.status_code == 422

        # Create curated opportunity
        created = client.post(
            "/v1/admin/opportunities",
            headers=_admin_headers(),
            json={
                "title": "Backend Go Intern",
                "company": "PT Karya Digital",
                "domain": "teknologi",
                "location": "Jakarta",
                "work_mode": "hybrid",
                "program_type": "mandiri",
                "min_semester": 5,
                "min_gpa": 3.2,
                "duration_months": 6,
                "majors": ["Informatika"],
                "skills": ["Go", "PostgreSQL", "go"],
                "required_documents": ["cv", "portofolio"],
                "deadline": "2027-03-01",
                "source_platform": "Portal Resmi",
                "source_url": "https://example.com/backend-go",
                "description": "Bergabung dengan tim backend Go dan PostgreSQL.",
            },
        )
        assert created.status_code == 201, created.text
        item = created.json()["item"]
        assert item["slug"] == "pt-karya-digital-backend-go-intern"
        assert item["skills"] == ["Go", "PostgreSQL"]
        assert fake_db.audit_logs[0]["action"] == "admin.opportunity.create"

        # Toggle active -> archived
        toggled = client.patch(
            f"/v1/admin/opportunities/{item['id']}",
            headers=_admin_headers(),
            json={"is_active": False},
        )
        assert toggled.status_code == 200
        assert toggled.json()["item"]["is_active"] is False
        assert fake_db.audit_logs[0]["action"] == "admin.opportunity.toggle"

        # Archive expired bulk action
        archived = client.post(
            "/v1/admin/opportunities/archive-expired",
            headers=_admin_headers(),
        )
        assert archived.status_code == 200
        assert archived.json()["archived_count"] == 1
        assert fake_db.audit_logs[0]["action"] == "admin.opportunity.archive_expired"

        # Delete created opportunity
        deleted = client.delete(
            f"/v1/admin/opportunities/{item['id']}",
            headers=_admin_headers(),
        )
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True
        assert fake_db.audit_logs[0]["action"] == "admin.opportunity.delete"

        # 404 on deleting non-existent ID
        missing = client.delete(
            f"/v1/admin/opportunities/{uuid.uuid4()}",
            headers=_admin_headers(),
        )
        assert missing.status_code == 404


def test_admin_draft_from_text_is_stateless_and_maps_fields() -> None:
    app, _, fake_extract = _build_app()
    with TestClient(app) as client:
        res = client.post(
            "/v1/admin/opportunities/draft-from-text",
            headers=_admin_headers(),
            json={
                "text": "Dibuka Data Analyst Intern di PT Nusantara Analitika Jakarta.",
                "source_url": "https://glints.com/id/opportunities/data-analyst",
            },
        )
    assert res.status_code == 200, res.text
    body = res.json()
    assert fake_extract.calls == [{"source_type": "text", "save": False, "user_id": None}]
    draft = body["draft"]
    assert draft["title"] == "Data Analyst Intern"
    assert draft["company"] == "PT Nusantara Analitika"
    assert draft["domain"] == "data"
    assert draft["work_mode"] == "hybrid"
    assert draft["min_semester"] == 5
    assert draft["min_gpa"] == 3.25
    assert draft["skills"] == ["SQL", "Python", "Tableau"]
    assert draft["source_platform"] == "Glints"
    assert body["warnings"] == []
    _assert_zero_pii_and_secrets(body)


def test_admin_ai_telemetry_feedback_and_operations_enforce_zero_pii() -> None:
    app, fake_db, _ = _build_app()
    with TestClient(app) as client:
        # AI Telemetry + Golden Set benchmarks
        ai_res = client.get("/v1/admin/ai-telemetry?days=14", headers=_admin_headers())
        assert ai_res.status_code == 200
        ai_body = ai_res.json()
        assert ai_body["days"] == 14
        assert ai_body["extraction_perf"]["p95_latency_ms"] == 1840
        assert ai_body["field_corrections"][0]["field"] == "deadline"
        # Real eval/reports/*.json loaded cleanly in repo
        assert ai_body["golden_benchmarks"]["ner_indobert_v2"]["core_f1_macro"] > 0.8
        assert ai_body["golden_benchmarks"]["rag_bm25"]["recall_at_1"] == 1.0
        _assert_zero_pii_and_secrets(ai_body)

        # Anonymized Feedback with automatic PII redaction on note
        fb_res = client.get("/v1/admin/feedback", headers=_admin_headers())
        assert fb_res.status_code == 200
        fb_body = fb_res.json()
        assert fb_body["summary"]["total"] == 2
        assert fb_body["summary"]["helpful_pct"] == 50.0
        assert fb_body["summary"]["by_target"]["assistant"]["helpful"] == 1
        assert fb_body["summary"]["by_target"]["extraction"]["unhelpful"] == 1
        # PII inside student feedback note MUST be redacted!
        _assert_zero_pii_and_secrets(fb_body)

        # Operations + reminders error redaction + purge-cache
        ops_res = client.get("/v1/admin/operations", headers=_admin_headers())
        assert ops_res.status_code == 200
        ops_body = ops_res.json()
        assert ops_body["reminders"]["sent"] == 12
        assert ops_body["search_cache"]["expired_entries"] == 2
        _assert_zero_pii_and_secrets(ops_body)

        purge_res = client.post(
            "/v1/admin/operations/purge-cache",
            headers=_admin_headers(),
        )
        assert purge_res.status_code == 200
        assert purge_res.json()["deleted_count"] == 2
        assert fake_db.audit_logs[0]["action"] == "admin.cache.purge"
        _assert_zero_pii_and_secrets(purge_res.json())


def test_helper_functions_for_model_names_and_domain_inference() -> None:
    assert (
        _safe_model_folder_name("../../ml/artifacts/ner_indobert_v2/onnx_int8")
        == "ner_indobert_v2"
    )
    assert _safe_model_folder_name("C:/Users/secret/assistant_tier_c/best") == "assistant_tier_c"
    assert _safe_model_folder_name("") is None
    assert _infer_domain("UI/UX Design Intern", ["DKV"], ["Figma"]) == "desain"
    assert _infer_domain("Software Engineer Intern", ["Informatika"], ["React"]) == "teknologi"
    assert _infer_domain("Finance Intern", ["Akuntansi"], ["Excel"]) == "keuangan"
    assert _infer_domain("General Intern", [], []) == "lainnya"
    assert (
        _sanitize_location("(", "Dibuka UI/UX Intern di Jakarta Selatan (Hybrid) 6 bulan")
        == "Jakarta Selatan"
    )
    assert _sanitize_location("Jakarta Selatan (Hybrid)", "") == "Jakarta Selatan"
    assert _sanitize_location("(", "Lowongan magang full remote dari rumah") == "Remote"
    assert _sanitize_location(")", "Lowongan magang nasional") == "Indonesia"


def test_admin_check_opportunity_links_handles_statuses_and_blocks_ssrf() -> None:
    fake_db = FakeAdminDb()
    fake_db.opportunities = [
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000001")),
            "title": "Live Intern",
            "company": "PT Hidup",
            "source_url": "https://live.example/intern",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000002")),
            "title": "Head Fallback Intern",
            "company": "PT Fallback",
            "source_url": "https://fallback.example/intern",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000003")),
            "title": "Closed Intern",
            "company": "PT Tutup",
            "source_url": "https://closed.example/404",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000004")),
            "title": "Bot Protected Intern",
            "company": "PT Linked",
            "source_url": "https://botwall.example/jobs",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000005")),
            "title": "SSRF Direct",
            "company": "PT Lokal",
            "source_url": "http://127.0.0.1:8000/internal",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000006")),
            "title": "SSRF Redirect",
            "company": "PT Hop",
            "source_url": "https://redirect-ssrf.example/go",
            "is_active": True,
        },
        {
            "id": str(uuid.UUID("10000000-0000-0000-0000-000000000007")),
            "title": "Timeout Intern",
            "company": "PT Lambat",
            "source_url": "https://timeout.example/slow",
            "is_active": True,
        },
    ]

    def _handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url == "https://live.example/intern":
            return httpx.Response(200)
        if url == "https://fallback.example/intern":
            if request.method == "HEAD":
                return httpx.Response(405)
            return httpx.Response(200)
        if url == "https://closed.example/404":
            return httpx.Response(404)
        if url == "https://botwall.example/jobs":
            return httpx.Response(403)
        if url == "https://redirect-ssrf.example/go":
            return httpx.Response(
                302, headers={"location": "http://169.254.169.254/latest/meta-data/"}
            )
        if url == "https://timeout.example/slow":
            raise httpx.ReadTimeout("timed out")
        return httpx.Response(500)

    transport = httpx.MockTransport(_handler)
    app, db, _ = _build_app(db=fake_db, link_check_transport=transport)

    with TestClient(app) as client:
        res = client.post(
            "/v1/admin/opportunities/check-links",
            headers=_admin_headers(),
            json={"limit": 20},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["checked"] == 7
        assert body["summary"] == {
            "ok": 2,
            "broken": 1,
            "restricted": 1,
            "unreachable": 1,
            "blocked": 2,
        }
        by_title = {item["title"]: item for item in body["results"]}
        assert by_title["Live Intern"]["status"] == "ok"
        assert by_title["Head Fallback Intern"]["status"] == "ok"
        assert by_title["Closed Intern"]["status"] == "broken"
        assert by_title["Closed Intern"]["http_status"] == 404
        assert by_title["Bot Protected Intern"]["status"] == "restricted"
        assert by_title["SSRF Direct"]["status"] == "blocked"
        assert by_title["SSRF Redirect"]["status"] == "blocked"
        assert by_title["Timeout Intern"]["status"] == "unreachable"
        assert db.audit_logs[0]["action"] == "admin.opportunity.check_links"
        _assert_zero_pii_and_secrets(body)


def test_admin_bulk_import_supports_dry_run_duplicate_detection_and_commit() -> None:
    app, db, _ = _build_app()
    batch = [
        # 1. Valid brand-new listing
        {
            "title": "Product Manager Intern",
            "company": "PT Produk Hebat",
            "domain": "bisnis",
            "location": "Jakarta Pusat",
            "work_mode": "hybrid",
            "program_type": "mandiri",
            "min_semester": 5,
            "min_gpa": 3.25,
            "duration_months": 6,
            "majors": ["Manajemen", "Teknik Industri"],
            "skills": ["Product Discovery", "SQL"],
            "required_documents": ["cv", "portofolio"],
            "deadline": "2027-05-01",
            "source_platform": "Portal Resmi",
            "source_url": "https://produkhebat.id/karir/pm-intern",
            "description": "Membantu riset pengguna dan roadmap fitur produk magang 6 bulan.",
            "is_active": True,
        },
        # 2. Duplicate of existing DB row (OPP_ID_1: Frontend Intern @ PT Alpha)
        {
            "title": "frontend intern",
            "company": "pt alpha",
            "domain": "teknologi",
            "location": "Jakarta",
            "work_mode": "hybrid",
            "program_type": "mandiri",
            "description": "Duplikat dari data existing di katalog utama.",
        },
        # 3. Intra-batch duplicate of row #1
        {
            "title": "Product Manager Intern",
            "company": "PT Produk Hebat",
            "domain": "bisnis",
            "location": "Jakarta Pusat",
            "work_mode": "hybrid",
            "program_type": "mandiri",
            "description": "Duplikat intra-batch baris pertama pada file yang sama.",
        },
        # 4. Invalid row (min_gpa > 4.0)
        {
            "title": "Invalid GPA Intern",
            "company": "PT Salah",
            "domain": "teknologi",
            "location": "Bandung",
            "min_gpa": 4.9,
            "description": "Lowongan dengan IPK tidak valid melebihi 4.0.",
        },
    ]

    with TestClient(app) as client:
        before_count = len(db.opportunities)

        # Dry run must NOT persist anything or record audit_logs
        dry = client.post(
            "/v1/admin/opportunities/bulk-import",
            headers=_admin_headers(),
            json={"items": batch, "dry_run": True, "skip_duplicates": True},
        )
        assert dry.status_code == 200
        dry_body = dry.json()
        assert dry_body["dry_run"] is True
        assert dry_body["total_rows"] == 4
        assert dry_body["valid_count"] == 1
        assert dry_body["inserted_count"] == 0
        assert dry_body["skipped_duplicates"] == 2
        assert dry_body["invalid_count"] == 1
        assert [r["status"] for r in dry_body["rows"]] == [
            "valid",
            "duplicate",
            "duplicate",
            "invalid",
        ]
        assert len(db.opportunities) == before_count
        _assert_zero_pii_and_secrets(dry_body)

        # Real commit inserts ONLY the 1 valid row and logs audit
        commit = client.post(
            "/v1/admin/opportunities/bulk-import",
            headers=_admin_headers(),
            json={"items": batch, "dry_run": False, "skip_duplicates": True},
        )
        assert commit.status_code == 200
        commit_body = commit.json()
        assert commit_body["dry_run"] is False
        assert commit_body["inserted_count"] == 1
        assert commit_body["skipped_duplicates"] == 2
        assert commit_body["invalid_count"] == 1
        assert len(db.opportunities) == before_count + 1
        assert db.audit_logs[0]["action"] == "admin.opportunity.bulk_import"
        assert db.audit_logs[0]["meta"]["inserted_count"] == 1
        _assert_zero_pii_and_secrets(commit_body)


def test_admin_announcements_crud_public_active_and_retry_failed_reminders() -> None:
    app, db, _ = _build_app()
    with TestClient(app) as client:
        # Reject dangerous XSS cta_href
        bad = client.post(
            "/v1/admin/announcements",
            headers=_admin_headers(),
            json={
                "title": "Pengumuman Tes",
                "body": "Isi pengumuman valid minimal lima karakter.",
                "cta_href": "javascript:alert(1)",
            },
        )
        assert bad.status_code == 422

        # Create live announcement
        created = client.post(
            "/v1/admin/announcements",
            headers=_admin_headers(),
            json={
                "title": "Magang BUMN 2027 Dibuka",
                "body": "Cek syarat dan kecocokan profilmu sebelum tenggat berakhir.",
                "tone": "info",
                "cta_label": "Eksplor Magang",
                "cta_href": "/lowongan",
                "is_active": True,
            },
        )
        assert created.status_code == 201
        ann_id = created.json()["item"]["id"]
        assert created.json()["item"]["live_status"] == "live"
        assert db.audit_logs[0]["action"] == "admin.announcement.create"

        # Create future scheduled announcement (must NOT appear in /v1/announcements/active)
        future = client.post(
            "/v1/admin/announcements",
            headers=_admin_headers(),
            json={
                "title": "Pemeliharaan Minggu Depan",
                "body": "Server akan di-upgrade singkat pada pukul 01.00 WIB.",
                "tone": "warn",
                "starts_at": "2099-01-01T00:00:00Z",
                "is_active": True,
            },
        )
        assert future.status_code == 201
        assert future.json()["item"]["live_status"] == "scheduled"

        # Public active endpoint (no auth required) returns ONLY the live announcement
        pub = client.get("/v1/announcements/active")
        assert pub.status_code == 200
        pub_items = pub.json()["items"]
        assert len(pub_items) == 1
        assert pub_items[0]["id"] == ann_id
        _assert_zero_pii_and_secrets(pub.json())

        # Admin list returns both
        listed = client.get("/v1/admin/announcements", headers=_admin_headers())
        assert listed.status_code == 200
        assert listed.json()["total"] == 2

        # Deactivate & delete
        patched = client.patch(
            f"/v1/admin/announcements/{ann_id}",
            headers=_admin_headers(),
            json={"is_active": False},
        )
        assert patched.status_code == 200
        assert patched.json()["item"]["live_status"] == "inactive"
        assert client.get("/v1/announcements/active").json()["items"] == []

        deleted = client.delete(
            f"/v1/admin/announcements/{ann_id}",
            headers=_admin_headers(),
        )
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True

        # Retry failed reminders resets ONLY non-expired failed reminder
        retried = client.post(
            "/v1/admin/operations/retry-failed-reminders",
            headers=_admin_headers(),
        )
        assert retried.status_code == 200
        assert retried.json()["reset_count"] == 1
        assert db.reminders[0]["error"] is None
        assert db.reminders[1]["error"] == "Old bounce"
        assert db.audit_logs[0]["action"] == "admin.reminders.retry_failed"
        _assert_zero_pii_and_secrets(retried.json())


def test_admin_team_roster_excludes_students_blocks_self_revoke_and_kb_coverage() -> None:
    app, db, _ = _build_app()
    with TestClient(app) as client:
        # AI telemetry includes live KB coverage (6 docs, 65 chunks, 0 PII)
        tel = client.get("/v1/admin/ai-telemetry?days=14", headers=_admin_headers())
        assert tel.status_code == 200
        kb = tel.json()["kb_coverage"]
        assert kb["total_docs"] >= 6
        assert kb["total_chunks"] >= 60
        _assert_zero_pii_and_secrets(tel.json())

        # Team roster returns ONLY admins, NEVER student emails
        roster = client.get("/v1/admin/team", headers=_admin_headers())
        assert roster.status_code == 200
        items = roster.json()["items"]
        assert len(items) == 2
        emails = {i["email"] for i in items}
        assert emails == {"admin@internsync.id", "kurator@internsync.id"}
        assert "budi.rahasia@kampus.ac.id" not in emails

        # Self-revoke MUST be blocked (400)
        self_rev = client.post(
            "/v1/admin/team/revoke",
            headers=_admin_headers(),
            json={"user_id": ADMIN_USER_ID},
        )
        assert self_rev.status_code == 400
        assert self_rev.json()["code"] == "cannot_revoke_self"

        # Revoking another team admin succeeds and removes them from roster
        other_id = str(uuid.UUID("cccccccc-cccc-cccc-cccc-cccccccccccc"))
        rev = client.post(
            "/v1/admin/team/revoke",
            headers=_admin_headers(),
            json={"user_id": other_id},
        )
        assert rev.status_code == 200
        assert rev.json()["revoked"] is True
        assert db.audit_logs[0]["action"] == "admin.role.revoke"

        after = client.get("/v1/admin/team", headers=_admin_headers()).json()["items"]
        assert len(after) == 1
        assert after[0]["email"] == "admin@internsync.id"


def test_presence_route_normalization_heartbeat_dedup_and_admin_exclusion() -> None:
    assert normalize_route_group("/") == "/"
    assert normalize_route_group("/beranda?tab=rekomendasi") == "/beranda"
    assert (
        normalize_route_group("/kelayakan/5b70ad77-2854-4cd9-bab2-eaf54562e7b1")
        == "/kelayakan"
    )
    assert normalize_route_group("/p/yoga-si-webdev") == "/p/[slug]"
    assert normalize_route_group("/peta/12345") == "/peta"
    assert normalize_route_group("/admin") is None
    assert normalize_route_group("/admin/pertumbuhan") is None
    assert normalize_route_group("/halaman-aneh") == "lainnya"

    app, db, _ = _build_app()
    student_token = _make_token(sub=STUDENT_USER_ID)
    student_headers = {"Authorization": f"Bearer {student_token}"}

    with TestClient(app) as client:
        # 1. Guest ping on landing
        g1 = client.post(
            "/v1/presence/heartbeat",
            json={"session_id": "guest-tab-session-001", "route": "/"},
        )
        assert g1.status_code == 200
        assert g1.json()["ignored"] is False

        # 2. Same student opens 2 tabs on /beranda -> must deduplicate to 1 logged-in user
        s1 = client.post(
            "/v1/presence/heartbeat",
            headers=student_headers,
            json={"session_id": "student-tab-session-001", "route": "/beranda"},
        )
        s2 = client.post(
            "/v1/presence/heartbeat",
            headers=student_headers,
            json={"session_id": "student-tab-session-002", "route": "/beranda"},
        )
        assert s1.status_code == 200 and s2.status_code == 200

        # 3. Admin user ping MUST be ignored (never inflates student metrics)
        a1 = client.post(
            "/v1/presence/heartbeat",
            headers=_admin_headers(),
            json={"session_id": "admin-tab-session-001", "route": "/beranda"},
        )
        assert a1.status_code == 200
        assert a1.json()["ignored"] is True

        # 4. /admin/* route ping MUST be ignored
        a2 = client.post(
            "/v1/presence/heartbeat",
            headers=student_headers,
            json={"session_id": "student-tab-admin-probe", "route": "/admin/operasi"},
        )
        assert a2.status_code == 200
        assert a2.json()["ignored"] is True

        # 5. Expired/malformed Bearer on heartbeat gracefully degrades to guest (never 401)
        bad_tok = client.post(
            "/v1/presence/heartbeat",
            headers={"Authorization": "Bearer not-a-valid-jwt"},
            json={"session_id": "expired-token-tab-001", "route": "/lowongan"},
        )
        assert bad_tok.status_code == 200
        assert bad_tok.json()["ignored"] is False

        # Check live presence via admin endpoint
        pres = client.get("/v1/admin/presence", headers=_admin_headers())
        assert pres.status_code == 200
        body = pres.json()
        assert body["online_logged_in"] == 1
        assert body["online_guests"] == 2
        assert body["online_total"] == 3
        assert body["active_tabs"] == 4
        # Ensure raw student user_id NEVER appears in active_presence storage or response
        assert STUDENT_USER_ID not in str(db.active_presence)
        _assert_zero_pii_and_secrets(body)

        # 6. Leave via text/plain (simulating navigator.sendBeacon) drops session immediately
        leave = client.post(
            "/v1/presence/leave",
            content='{"session_id":"guest-tab-session-001"}',
            headers={"Content-Type": "text/plain"},
        )
        assert leave.status_code == 200
        assert leave.json()["ok"] is True

        pres_after = client.get("/v1/admin/presence", headers=_admin_headers()).json()
        assert pres_after["online_guests"] == 1
        assert pres_after["online_total"] == 2


def test_admin_growth_authorization_formatting_gap_and_zero_pii_contract() -> None:
    assert _pretty_term("teknik informatika") == "Teknik Informatika"
    assert _pretty_term("sql") == "SQL"
    assert _pretty_term("ui/ux design") == "UI/UX Design"
    assert _pretty_term("bisnis dan manajemen") == "Bisnis dan Manajemen"

    app, _, _ = _build_app()
    student_headers = {"Authorization": f"Bearer {_make_token(sub=STUDENT_USER_ID)}"}

    with TestClient(app) as client:
        # Student cannot access /presence or /growth
        assert client.get("/v1/admin/presence", headers=student_headers).status_code == 403
        assert client.get("/v1/admin/growth", headers=student_headers).status_code == 403

        # Invalid months range -> 422
        assert (
            client.get("/v1/admin/growth?months=2", headers=_admin_headers()).status_code
            == 422
        )
        assert (
            client.get("/v1/admin/growth?months=24", headers=_admin_headers()).status_code
            == 422
        )

        # Valid 6-month growth report
        resp = client.get("/v1/admin/growth?months=6", headers=_admin_headers())
        assert resp.status_code == 200
        data = resp.json()
        assert data["months"] == 6
        assert data["kpis"]["total_users"] == 24
        assert data["kpis"]["mom_growth_pct"] == 60.0
        assert data["kpis"]["onboarding_rate_pct"] == 75.0
        assert len(data["monthly_series"]) == 2
        assert data["application_pipeline"]["total"] == 20

        # Demographics formatted cleanly
        programs = [p["program"] for p in data["demographics"]["top_programs"]]
        assert programs == ["Teknik Informatika", "Sistem Informasi"]
        skills = [s["skill"] for s in data["demographics"]["top_skills"]]
        assert skills == ["SQL", "UI/UX", "Python"]

        # Supply-demand gap prioritizes unmet demand (desain: 9 vs 2 -> kurang_lowongan)
        gap = data["supply_demand_gap"]
        assert gap[0]["domain"] == "desain"
        assert gap[0]["status"] == "kurang_lowongan"
        assert any(g["domain"] == "hukum" and g["status"] == "surplus" for g in gap)

        # Overview includes enriched user KPIs + live_presence
        ov = client.get("/v1/admin/overview", headers=_admin_headers()).json()
        assert ov["kpis"]["total_users"] == 24
        assert ov["kpis"]["mau_30d"] == 19
        assert "live_presence" in ov

        # Strict Zero-PII & Zero-Secret contract check
        _assert_zero_pii_and_secrets(data)
        _assert_zero_pii_and_secrets(ov)


@pytest.mark.asyncio
async def test_supabase_admin_rpc_handles_204_void_response() -> None:
    from app.db import SupabaseAdmin

    def _handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path.endswith("/rpc/upsert_active_presence")
        return httpx.Response(204)

    admin = SupabaseAdmin(_test_settings())
    admin._client = httpx.AsyncClient(
        base_url="https://example.supabase.co/rest/v1",
        transport=httpx.MockTransport(_handler),
    )
    try:
        res = await admin.rpc(
            "upsert_active_presence",
            {
                "p_session_key": "sess12345678",
                "p_actor_fingerprint": None,
                "p_is_authenticated": False,
                "p_route_group": "/beranda",
            },
        )
        assert res is None
    finally:
        await admin.aclose()


def test_announcement_cta_href_rejects_backslash_open_redirect() -> None:
    """H-02: Backslash path like `/\\evil.com` must be rejected in cta_href."""
    from pydantic import ValidationError

    from app.schemas.admin import AnnouncementCreateRequest

    with pytest.raises(ValidationError):
        AnnouncementCreateRequest(
            title="Info Penting",
            body="Klik tautan berikut untuk melihat detail.",
            cta_label="Buka",
            cta_href="/\\evil.com",
        )
    valid = AnnouncementCreateRequest(
        title="Info Penting",
        body="Klik tautan berikut untuk melihat detail.",
        cta_label="Buka",
        cta_href="/lowongan",
    )
    assert valid.cta_href == "/lowongan"
