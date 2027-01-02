"""Unit & router tests for Practice Room endpoints (docs/05 §5, docs/10 Fase 8.1)."""

from __future__ import annotations

import json
import uuid
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from internsync_ai.llm import FakeLLMClient, InMemoryUsageStore, LLMResult, UsageService
from slowapi.errors import RateLimitExceeded

from app.config import Settings
from app.deps import Principal, current_user
from app.errors import register_exception_handlers
from app.middleware import RequestIdMiddleware
from app.practice_service import DAILY_SESSION_LIMIT, PracticeService
from app.ratelimit import limiter, rate_limit_handler
from app.routers import api_router


@pytest.fixture(autouse=True)
def _reset_limiter() -> Iterator[None]:
    limiter.reset()
    yield
    limiter.reset()


class _FakeAdmin:
    """In-memory SupabaseAdmin stub recording every table touch for privacy assertions."""

    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "consents": [],
            "postings": [],
            "practice_sessions": [],
            "practice_turns": [],
        }
        self.queried_tables: list[str] = []

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        self.queried_tables.append(f"insert:{table}")
        stored: list[dict[str, Any]] = []
        for raw in rows:
            row = dict(raw)
            row.setdefault("id", str(uuid.uuid4()))
            self.tables.setdefault(table, []).append(row)
            stored.append(row)
        return stored

    def _matches(self, row: dict[str, Any], params: dict[str, str]) -> bool:
        for key, expr in params.items():
            if key in {"select", "order", "limit"}:
                continue
            if expr.startswith("eq."):
                if str(row.get(key)) != expr[3:]:
                    return False
            elif expr.startswith("gte."):
                # All inserted rows in tests are from today
                continue
        return True

    async def select(
        self, table: str, *, params: dict[str, str], limit: int | None = None
    ) -> list[dict[str, Any]]:
        self.queried_tables.append(f"select:{table}")
        rows = [r for r in self.tables.get(table, []) if self._matches(r, params)]
        if params.get("order", "").endswith(".desc"):
            rows = list(reversed(rows))
        if limit is not None:
            rows = rows[:limit]
        return rows

    async def select_one(
        self, table: str, *, params: dict[str, str]
    ) -> dict[str, Any] | None:
        rows = await self.select(table, params=params, limit=1)
        return rows[0] if rows else None

    async def update(
        self, table: str, *, params: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        self.queried_tables.append(f"update:{table}")
        updated: list[dict[str, Any]] = []
        for row in self.tables.get(table, []):
            if self._matches(row, params):
                row.update(values)
                updated.append(row)
        return updated


def _parse_sse(body: str) -> list[tuple[str, dict[str, Any]]]:
    events: list[tuple[str, dict[str, Any]]] = []
    event_name = ""
    for line in body.splitlines():
        if line.startswith("event:"):
            event_name = line[len("event:") :].strip()
        elif line.startswith("data:"):
            payload = json.loads(line[len("data:") :].strip())
            events.append((event_name, payload))
    return events


def _make_app(
    *,
    user_id: uuid.UUID | None,
    admin: _FakeAdmin,
    client: FakeLLMClient | None = None,
    usage: UsageService | None = None,
) -> tuple[FastAPI, PracticeService]:
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    app.add_middleware(RequestIdMiddleware)
    register_exception_handlers(app)

    settings = Settings(llm_model_dialog="gemini-3.5-flash-lite")
    service = PracticeService(
        settings=settings,
        admin=admin,  # type: ignore[arg-type]
        client=client,
        usage=usage,
    )
    app.state.practice_service = service

    principal = (
        Principal(kind="user", user_id=user_id, email="uji@internsync.test")
        if user_id is not None
        else Principal(kind="guest", user_id=None, email=None)
    )

    def _override_user(request: Request) -> Principal:
        request.state.principal = principal
        return principal

    app.dependency_overrides[current_user] = _override_user
    app.include_router(api_router)
    return app, service


def _valid_rubric_json() -> str:
    return json.dumps(
        {
            "parts": [
                {"name": "situasi", "present": 1, "note": "Konteks proyek HMJ jelas."},
                {"name": "tugas", "present": 1, "note": "Menyebut peran penulis konten."},
                {"name": "aksi", "present": 1, "note": "Membuat kalender konten mingguan."},
                {"name": "hasil", "present": 1, "note": "Kenaikan keterlibatan 25%."},
            ],
            "advice": "Pertahankan struktur STAR dan jeda singkat sebelum menyebut angka hasil.",
        }
    )


def test_full_three_turn_session_with_sse_rubric_usage_and_consent_gate_off() -> None:
    uid = uuid.UUID("11111111-1111-1111-1111-111111111111")
    admin = _FakeAdmin()
    usage_store = InMemoryUsageStore()
    usage = UsageService(usage_store, daily_budget_usd=2.0)
    llm = FakeLLMClient(
        [
            LLMResult(
                text="Apa hasil terukur dari proyek konten tersebut?",
                model="gemini-3.5-flash-lite",
            ),
            LLMResult(
                text="Bagaimana cara kamu merespons kritik editor?",
                model="gemini-3.5-flash-lite",
            ),
            LLMResult(
                text=_valid_rubric_json(),
                model="gemini-3.5-flash-lite",
                input_tokens=300,
                output_tokens=120,
            ),
        ]
    )
    app, service = _make_app(user_id=uid, admin=admin, client=llm, usage=usage)
    http = TestClient(app)

    # Request store_transcript=True WITHOUT consent row -> double gate C19 must force False!
    created = http.post(
        "/v1/practice/sessions",
        json={"scenario": "wawancara", "style": "standar", "store_transcript": True},
    )
    assert created.status_code == 200
    c_body = created.json()
    session_id = c_body["session_id"]
    assert c_body["persona"]["name"] == "Pewawancara HR"
    assert c_body["persona"]["voice"] == "id-ID"
    assert c_body["store_transcript"] is False
    assert c_body["first_question"]

    # Turn 1 -> SSE tokens + done (not finished)
    t1 = http.post(
        f"/v1/practice/sessions/{session_id}/turns",
        json={
            "transcript": "Di HMJ saya mengelola konten Instagram selama satu semester.",
            "metrics": {"wpm": 132, "pauses": 2, "fillers": 1, "duration_s": 25},
        },
    )
    assert t1.status_code == 200
    assert t1.headers["content-type"].startswith("text/event-stream")
    ev1 = _parse_sse(t1.text)
    assert any(name == "token" for name, _ in ev1)
    assert ev1[-1][0] == "done"
    assert ev1[-1][1]["turn"] == 1
    assert ev1[-1][1]["finished"] is False
    assert "hasil terukur" in ev1[-1][1]["question"]

    # Turn 2 -> SSE tokens + done
    t2 = http.post(
        f"/v1/practice/sessions/{session_id}/turns",
        json={
            "transcript": "Keterlibatan naik 25 persen berkat kalender editorial mingguan.",
            "metrics": {"wpm": 128, "pauses": 1, "fillers": 0, "duration_s": 20},
        },
    )
    assert t2.status_code == 200
    ev2 = _parse_sse(t2.text)
    assert ev2[-1][1]["turn"] == 2
    assert ev2[-1][1]["finished"] is False

    # Turn 3 -> completes 3 core questions -> finished=True
    t3 = http.post(
        f"/v1/practice/sessions/{session_id}/turns",
        json={
            "transcript": "Saya catat masukan editor lalu revisi draf sebelum jam tayang.",
            "metrics": {"wpm": 135, "pauses": 1, "fillers": 1, "duration_s": 15},
        },
    )
    assert t3.status_code == 200
    ev3 = _parse_sse(t3.text)
    assert ev3[-1][1]["turn"] == 3
    assert ev3[-1][1]["finished"] is True

    # Finish -> structured rubric + aggregated delivery metrics
    fin = http.post(f"/v1/practice/sessions/{session_id}/finish")
    assert fin.status_code == 200
    summary = fin.json()["summary"]
    assert summary["structure"]["score"] == 4
    assert summary["structure"]["of"] == 4
    assert summary["turns_answered"] == 3
    assert summary["tempo"]["status"] == "ideal"
    assert summary["fillers"]["total"] == 2
    assert summary["duration_total_s"] == pytest.approx(60.0)

    # Privacy invariants:
    # 1. Zero rows written to practice_turns when consent is OFF
    assert admin.tables["practice_turns"] == []
    # 2. Ephemeral runtime wiped immediately after /finish
    assert uuid.UUID(session_id) not in service._runtime
    # 3. Profiles table was NEVER queried
    assert not any("profiles" in q for q in admin.queried_tables)
    # 4. Usage recorded both dialog and rubric kinds
    kinds = [r.kind for r in usage_store.records]
    assert "dialog" in kinds
    assert "rubric" in kinds
    # 5. LLM payload never contained profile/audio keys
    for call in llm.calls:
        blob = json.dumps(call).lower()
        assert "audio" not in blob
        assert "documents_owned" not in blob
        assert "gpa" not in blob

    # Calling /finish again is idempotent; calling /turns on ended session -> 409
    fin2 = http.post(f"/v1/practice/sessions/{session_id}/finish")
    assert fin2.status_code == 200
    assert fin2.json()["summary"]["structure"]["score"] == 4

    after_end = http.post(
        f"/v1/practice/sessions/{session_id}/turns",
        json={"transcript": "Tambahan"},
    )
    assert after_end.status_code == 409
    assert after_end.json()["code"] == "conflict"


def test_consent_on_persists_turns_and_posting_tailors_first_question() -> None:
    uid = uuid.UUID("22222222-2222-2222-2222-222222222222")
    posting_id = uuid.UUID("33333333-3333-3333-3333-333333333333")
    admin = _FakeAdmin()
    admin.tables["consents"].append(
        {"user_id": str(uid), "purpose": "store_practice_transcript", "granted": True}
    )
    admin.tables["postings"].append(
        {
            "id": str(posting_id),
            "user_id": str(uid),
            "title": "Data Analyst Intern",
            "company": "PT Energi Nusantara",
            "requirements": {
                "required_skills": {"value": ["Python", "SQL"], "status": "ditemukan"}
            },
        }
    )
    app, _ = _make_app(user_id=uid, admin=admin, client=None)
    http = TestClient(app)

    created = http.post(
        "/v1/practice/sessions",
        json={
            "scenario": "wawancara",
            "style": "ramah",
            "posting_id": str(posting_id),
            "store_transcript": True,
        },
    )
    assert created.status_code == 200
    body = created.json()
    assert body["store_transcript"] is True
    assert "Data Analyst Intern" in body["first_question"]

    sid = body["session_id"]
    turn = http.post(
        f"/v1/practice/sessions/{sid}/turns",
        json={"transcript": "Saya terbiasa memakai Python dan SQL untuk tugas kuliah."},
    )
    assert turn.status_code == 200
    # Turn 0 (first interviewer Q) + Turn 1 (user answer) + Turn 2 (next interviewer Q)
    assert len(admin.tables["practice_turns"]) == 3


def test_daily_ten_session_limit_and_budget_exhausted_and_auth_and_audio_rejection() -> None:
    uid = uuid.UUID("44444444-4444-4444-4444-444444444444")
    admin = _FakeAdmin()
    for _ in range(DAILY_SESSION_LIMIT):
        admin.tables["practice_sessions"].append(
            {
                "id": str(uuid.uuid4()),
                "user_id": str(uid),
                "scenario": "presentasi",
                "style": "standar",
            }
        )

    app, _ = _make_app(user_id=uid, admin=admin)
    http = TestClient(app)

    # Removed scenario 'sidang' is rejected cleanly with 422 (G1.1 / MAT-26A)
    invalid = http.post("/v1/practice/sessions", json={"scenario": "sidang"})
    assert invalid.status_code == 422

    blocked = http.post("/v1/practice/sessions", json={"scenario": "presentasi"})
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"

    # Guest rejected with 401 on all 3 routes
    guest_app, _ = _make_app(user_id=None, admin=admin)
    guest_http = TestClient(guest_app)
    assert guest_http.post("/v1/practice/sessions", json={}).status_code == 401
    fake_sid = uuid.uuid4()
    assert guest_http.post(
        f"/v1/practice/sessions/{fake_sid}/turns", json={"transcript": "halo"}
    ).status_code == 401
    assert guest_http.post(f"/v1/practice/sessions/{fake_sid}/finish").status_code == 401

    # Reject unknown audio fields (extra="forbid")
    fresh_admin = _FakeAdmin()
    exhausted_usage = UsageService(InMemoryUsageStore(spent_usd=2.5), daily_budget_usd=2.0)
    llm = FakeLLMClient([LLMResult(text="Pertanyaan?", model="gemini-3.5-flash-lite")])
    app2, _ = _make_app(user_id=uid, admin=fresh_admin, client=llm, usage=exhausted_usage)
    http2 = TestClient(app2)

    s = http2.post("/v1/practice/sessions", json={"scenario": "presentasi"}).json()
    sid = s["session_id"]

    audio_attempt = http2.post(
        f"/v1/practice/sessions/{sid}/turns",
        json={"transcript": "halo", "audio_base64": "AAAA"},
    )
    assert audio_attempt.status_code == 422

    # Exhausted budget falls back gracefully to deterministic question bank (B-10)
    budget_hit = http2.post(
        f"/v1/practice/sessions/{sid}/turns",
        json={"transcript": "Masalah utama adalah antrean panjang."},
    )
    assert budget_hit.status_code == 200
    assert budget_hit.headers["content-type"].startswith("text/event-stream")
    budget_events = _parse_sse(budget_hit.text)
    assert budget_events[-1][0] == "done"
    assert budget_events[-1][1]["question"]
    assert llm.calls == []

    # Cross-user session lookup returns 404
    other_app, _ = _make_app(
        user_id=uuid.UUID("55555555-5555-5555-5555-555555555555"),
        admin=fresh_admin,
    )
    other_http = TestClient(other_app)
    assert other_http.post(
        f"/v1/practice/sessions/{sid}/turns", json={"transcript": "intip"}
    ).status_code == 404
    assert other_http.post(f"/v1/practice/sessions/{sid}/finish").status_code == 404


def test_followup_turn_preserves_core_question_and_allows_four_turns() -> None:
    uid = uuid.UUID("66666666-6666-6666-6666-666666666666")
    admin = _FakeAdmin()
    llm = FakeLLMClient(
        [
            LLMResult(
                text="[LANJUTAN] Bisa sebutkan angka dampaknya?",
                model="gemini-3.5-flash-lite",
            ),
            LLMResult(
                text="Ceritakan kendala terbesar pada proyek kampusmu.",
                model="gemini-3.5-flash-lite",
            ),
            LLMResult(
                text="Bagaimana langkahmu jika menerima kritik di minggu pertama?",
                model="gemini-3.5-flash-lite",
            ),
        ]
    )
    app, _ = _make_app(user_id=uid, admin=admin, client=llm)
    http = TestClient(app)

    sid = http.post("/v1/practice/sessions", json={"scenario": "wawancara"}).json()["session_id"]

    # Turn 1: LLM asks a [LANJUTAN] follow-up -> tag stripped, core index not incremented
    r1 = http.post(
        f"/v1/practice/sessions/{sid}/turns", json={"transcript": "Saya buat konten."}
    )
    t1 = _parse_sse(r1.text)
    streamed_t1 = "".join(data["text"] for name, data in t1 if name == "token")
    assert "[LANJUTAN]" not in streamed_t1
    assert t1[-1][1]["question"] == "Bisa sebutkan angka dampaknya?"
    assert t1[-1][1]["finished"] is False

    # Turn 2: moves to core question 2
    r2 = http.post(
        f"/v1/practice/sessions/{sid}/turns", json={"transcript": "Naik 30 persen."}
    )
    t2 = _parse_sse(r2.text)
    assert t2[-1][1]["turn"] == 2
    assert t2[-1][1]["finished"] is False

    # Turn 3: moves to core question 3
    r3 = http.post(
        f"/v1/practice/sessions/{sid}/turns", json={"transcript": "Kendala jadwal."}
    )
    t3 = _parse_sse(r3.text)
    assert t3[-1][1]["turn"] == 3
    assert t3[-1][1]["finished"] is False

    # Turn 4: hits MAX_USER_TURNS (4) -> closes cleanly
    r4 = http.post(
        f"/v1/practice/sessions/{sid}/turns", json={"transcript": "Saya catat revisi."}
    )
    t4 = _parse_sse(r4.text)
    assert t4[-1][1]["turn"] == 4
    assert t4[-1][1]["finished"] is True
