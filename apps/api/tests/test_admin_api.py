"""Security, authorization, and Zero-PII contract tests for `/v1/admin/*` (ADR 0019 / docs/21)."""

from __future__ import annotations

import uuid
from typing import Any

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.admin_service import AdminService, _safe_model_folder_name
from app.config import Settings, get_settings
from app.errors import register_exception_handlers
from app.ratelimit import limiter
from app.routers import admin as admin_router

JWT_SECRET = "test-jwt-secret-for-admin-verification-32-bytes"
ADMIN_USER_ID = str(uuid.UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"))
STUDENT_USER_ID = str(uuid.UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"))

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
    payload = {
        "aud": "guest-extraction",
        "jti": "guest-1",
    }
    return str(jwt.encode(payload, "guest-secret-32-bytes-minimum-key", algorithm="HS256"))


class FakeAdminDb:
    """In-memory stub for SupabaseAdmin RPC calls."""

    def __init__(self, overview_payload: dict[str, Any] | None = None) -> None:
        self.overview_payload = overview_payload or {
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
        self.rpc_calls: list[tuple[str, dict[str, Any]]] = []

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        self.rpc_calls.append((fn, params))
        if fn == "admin_overview_metrics":
            return self.overview_payload
        return {}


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


def _build_app(db: FakeAdminDb | None = None) -> tuple[FastAPI, FakeAdminDb]:
    fake_db = db or FakeAdminDb()
    settings = _test_settings()
    app = FastAPI()
    app.state.limiter = limiter
    app.state.settings = settings
    app.state.admin_service = AdminService(
        settings=settings,
        admin=fake_db,  # type: ignore[arg-type]
        ner_model=object(),
        assistant_router=object(),
        llm_client=object(),
    )
    register_exception_handlers(app)
    app.dependency_overrides[get_settings] = lambda: settings
    app.include_router(admin_router.router, prefix="/v1")
    return app, fake_db


def _assert_zero_pii_and_secrets(payload: Any, *, secrets: list[str], path: str = "$") -> None:
    if isinstance(payload, dict):
        for key, value in payload.items():
            lowered = str(key).lower()
            assert lowered not in FORBIDDEN_PII_AND_SECRET_KEYS, (
                f"Forbidden PII/secret key '{key}' found at {path}.{key}"
            )
            _assert_zero_pii_and_secrets(value, secrets=secrets, path=f"{path}.{key}")
    elif isinstance(payload, list):
        for idx, item in enumerate(payload):
            _assert_zero_pii_and_secrets(item, secrets=secrets, path=f"{path}[{idx}]")
    elif isinstance(payload, str):
        for secret in secrets:
            assert secret not in payload, f"Secret leaked in value at {path}"
        assert "@" not in payload, f"Email-like string leaked at {path}: {payload}"


def test_admin_overview_requires_authentication() -> None:
    app, _ = _build_app()
    with TestClient(app) as client:
        res = client.get("/v1/admin/overview")
    assert res.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        _make_token(sub=STUDENT_USER_ID, app_metadata={}),
        _make_token(sub=STUDENT_USER_ID, app_metadata={"role": "student"}),
        # Client-editable user_metadata MUST NEVER grant admin access!
        _make_token(
            sub=STUDENT_USER_ID,
            app_metadata={},
            user_metadata={"role": "admin"},
        ),
        _make_guest_ticket(),
    ],
)
def test_admin_overview_rejects_non_admin_and_spoofed_user_metadata(token: str) -> None:
    app, fake_db = _build_app()
    with TestClient(app) as client:
        res = client.get(
            "/v1/admin/overview",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert res.status_code == 403
    assert res.json()["code"] == "forbidden"
    assert fake_db.rpc_calls == []


def test_admin_overview_returns_live_kpis_runtime_health_and_zero_pii() -> None:
    app, fake_db = _build_app()
    admin_token = _make_token(
        sub=ADMIN_USER_ID,
        app_metadata={"role": "admin"},
        email="yoga@internsync.id",
    )

    with TestClient(app) as client:
        res = client.get(
            "/v1/admin/overview",
            headers={"Authorization": f"Bearer {admin_token}"},
        )

    assert res.status_code == 200, res.text
    body = res.json()
    assert fake_db.rpc_calls == [("admin_overview_metrics", {})]

    assert body["kpis"]["extractions_total"] == 42
    assert body["kpis"]["extractions_7d"] == 18
    assert body["kpis"]["confirm_rate_pct"] == 69.0
    assert body["kpis"]["opportunities_active"] == 34
    assert body["kpis"]["opportunities_expired"] == 2
    assert body["kpis"]["llm_spent_today_usd"] == pytest.approx(0.0412)
    assert body["kpis"]["llm_budget_daily_usd"] == 2.0
    assert body["kpis"]["llm_budget_pct"] == 2.1
    assert body["kpis"]["feedback_helpful_pct"] == 87.5

    health = body["runtime_health"]
    assert health["supabase_ok"] is True
    assert health["supabase_latency_ms"] >= 1
    assert health["ner_onnx_active"] is True
    assert health["ner_model_name"] == "ner_indobert_v2"
    assert health["assistant_onnx_active"] is True
    assert health["assistant_model_name"] == "assistant_tier_c"
    assert health["llm_configured"] is True
    assert health["llm_key_count"] == 3
    assert health["google_cse_configured"] is False

    assert [stage["stage"] for stage in body["funnel"]] == [
        "extractions",
        "postings",
        "applied",
        "practice",
        "portfolios",
    ]
    assert body["eligibility_distribution"]["memenuhi"] == 12
    assert body["portfolio_adoption"]["published"] == 6
    assert body["portfolio_adoption"]["by_template"]["editorial-atelier"] == 4

    # Strict Zero-PII & Zero-Secret leak verification
    _assert_zero_pii_and_secrets(
        body,
        secrets=[
            "super-secret-service-role-token",
            "super-secret-llm-key-1",
            "super-secret-llm-key-2",
            "super-secret-llm-key-3",
            JWT_SECRET,
            "yoga@internsync.id",
            "../../ml/artifacts",
        ],
    )


def test_safe_model_folder_name_never_leaks_disk_paths() -> None:
    assert (
        _safe_model_folder_name("../../ml/artifacts/ner_indobert_v2/onnx_int8")
        == "ner_indobert_v2"
    )
    assert _safe_model_folder_name("C:/Users/secret/assistant_tier_c/best") == "assistant_tier_c"
    assert _safe_model_folder_name("") is None
