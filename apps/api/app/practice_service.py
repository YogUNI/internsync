"""Practice Room service: session lifecycle, SSE dialog turns, consent gate C19, rubric finish.

Golden Rules enforced here:
- Never reads `public.profiles` (user profile is never sent to LLM providers).
- Never accepts or stores audio recordings.
- Writes `public.practice_turns` ONLY when both request `store_transcript=true`
  AND the user's latest `consents` row for `store_practice_transcript` is `granted=true`.
- Ephemeral in-memory turn context is wiped immediately upon `/finish` (or after 2h TTL).
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from internsync_ai.llm import (
    BudgetExhausted,
    LLMClient,
    LLMResponseError,
    LLMResult,
    LLMUnavailable,
    UnknownModelPrice,
    UsageService,
)
from internsync_ai.practice import (
    CLOSING_MESSAGE,
    MAX_CORE_QUESTIONS,
    MAX_USER_TURNS,
    PracticeSummary,
    PracticeTurnRecord,
    Scenario,
    Style,
    TurnMetrics,
    build_interviewer_messages,
    build_question_bank,
    build_summary,
    estimate_tokens,
    evaluate_rubric,
    fallback_rubric,
    persona_for,
    posting_context_from_row,
    sanitize_question,
    stream_next_question,
)

from app.config import Settings
from app.db import SupabaseAdmin
from app.errors import ProblemError

DAILY_SESSION_LIMIT = 10
MAX_FOLLOWUPS = max(0, MAX_USER_TURNS - MAX_CORE_QUESTIONS)
_FOLLOWUP_TAG = "[lanjutan]"
_RUNTIME_TTL_SECONDS = 7200.0
logger = logging.getLogger(__name__)


@dataclass
class _SessionRuntime:
    user_id: uuid.UUID
    scenario: Scenario
    style: Style
    posting_context: dict[str, Any] | None
    question_bank: list[str]
    store_transcript: bool
    history: list[PracticeTurnRecord] = field(default_factory=list)
    metrics: list[TurnMetrics] = field(default_factory=list)
    user_turns: int = 0
    next_core_index: int = 1
    followups_used: int = 0
    created_monotonic: float = field(default_factory=time.monotonic)


def _sse_event(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


class PracticeService:
    """Orchestrates Ruang Latihan sessions, streaming turns, and rubric summaries."""

    def __init__(
        self,
        *,
        settings: Settings,
        admin: SupabaseAdmin | None,
        client: LLMClient | None = None,
        usage: UsageService | None = None,
    ) -> None:
        self._settings = settings
        self._admin = admin
        self._client = client
        self._usage = usage
        self._runtime: dict[uuid.UUID, _SessionRuntime] = {}

    def _require_admin(self) -> SupabaseAdmin:
        if self._admin is None:
            raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
        return self._admin

    def _dialog_model(self) -> str:
        return (
            self._settings.llm_model_dialog
            or self._settings.llm_model_extract
            or "gemini-3.5-flash-lite"
        )

    def _prune_stale_runtime(self) -> None:
        now = time.monotonic()
        stale = [
            sid
            for sid, state in self._runtime.items()
            if now - state.created_monotonic > _RUNTIME_TTL_SECONDS
        ]
        for sid in stale:
            self._runtime.pop(sid, None)

    async def _has_transcript_consent(self, user_id: uuid.UUID) -> bool:
        admin = self._require_admin()
        row = await admin.select_one(
            "consents",
            params={
                "user_id": f"eq.{user_id}",
                "purpose": "eq.store_practice_transcript",
                "order": "created_at.desc",
                "select": "granted",
            },
        )
        return bool(row and row.get("granted") is True)

    async def _enforce_daily_limit(self, user_id: uuid.UUID) -> int:
        admin = self._require_admin()
        start_of_day = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        rows = await admin.select(
            "practice_sessions",
            params={
                "user_id": f"eq.{user_id}",
                "started_at": f"gte.{start_of_day.isoformat()}",
                "select": "id",
            },
        )
        if len(rows) >= DAILY_SESSION_LIMIT:
            raise ProblemError(
                429,
                "rate_limited",
                "Daily practice limit reached",
                f"Batas {DAILY_SESSION_LIMIT} sesi latihan per hari sudah tercapai. "
                "Coba lagi besok.",
            )
        return len(rows)

    async def _load_posting_context(
        self, user_id: uuid.UUID, posting_id: uuid.UUID | None
    ) -> dict[str, Any] | None:
        if posting_id is None:
            return None
        admin = self._require_admin()
        posting = await admin.select_one(
            "postings",
            params={
                "id": f"eq.{posting_id}",
                "user_id": f"eq.{user_id}",
                "select": "id,title,company,requirements",
            },
        )
        if posting is None:
            raise ProblemError(404, "not_found", "Not found", "Lowongan tidak ditemukan.")
        return posting_context_from_row(posting)

    async def create_session(
        self,
        user_id: uuid.UUID,
        *,
        scenario: Scenario,
        style: Style,
        posting_id: uuid.UUID | None,
        store_transcript: bool,
    ) -> dict[str, Any]:
        self._prune_stale_runtime()
        admin = self._require_admin()
        today_count = await self._enforce_daily_limit(user_id)

        posting_context = await self._load_posting_context(user_id, posting_id)
        effective_store = bool(
            store_transcript and await self._has_transcript_consent(user_id)
        )

        question_bank = build_question_bank(scenario, posting_context, variant=today_count)
        first_question = question_bank[0]
        persona = persona_for(scenario)

        inserted = await admin.insert(
            "practice_sessions",
            [
                {
                    "user_id": str(user_id),
                    "posting_id": str(posting_id) if posting_id else None,
                    "scenario": scenario,
                    "style": style,
                }
            ],
        )
        session_id = uuid.UUID(str(inserted[0]["id"]))

        first_turn = PracticeTurnRecord(turn_index=0, role="interviewer", text=first_question)
        if effective_store:
            await admin.insert(
                "practice_turns",
                [
                    {
                        "session_id": str(session_id),
                        "user_id": str(user_id),
                        "turn_index": 0,
                        "role": "interviewer",
                        "text": first_question,
                        "metrics": None,
                    }
                ],
            )

        self._runtime[session_id] = _SessionRuntime(
            user_id=user_id,
            scenario=scenario,
            style=style,
            posting_context=posting_context,
            question_bank=question_bank,
            store_transcript=effective_store,
            history=[first_turn],
            next_core_index=1,
        )

        return {
            "session_id": session_id,
            "scenario": scenario,
            "style": style,
            "persona": persona.model_dump(),
            "first_question": first_question,
            "store_transcript": effective_store,
        }

    async def _load_owned_session_row(
        self, session_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict[str, Any]:
        admin = self._require_admin()
        row = await admin.select_one(
            "practice_sessions",
            params={
                "id": f"eq.{session_id}",
                "user_id": f"eq.{user_id}",
                "select": "id,user_id,posting_id,scenario,style,ended_at,summary",
            },
        )
        if row is None:
            raise ProblemError(404, "not_found", "Not found", "Sesi latihan tidak ditemukan.")
        return row

    async def _get_or_restore_runtime(
        self, session_id: uuid.UUID, user_id: uuid.UUID, *, allow_ended: bool
    ) -> tuple[_SessionRuntime, dict[str, Any]]:
        row = await self._load_owned_session_row(session_id, user_id)
        if not allow_ended and row.get("ended_at") is not None:
            raise ProblemError(
                409, "conflict", "Session ended", "Sesi latihan ini sudah selesai."
            )

        runtime = self._runtime.get(session_id)
        if runtime is not None and runtime.user_id == user_id:
            return runtime, row

        raw_scenario = str(row.get("scenario") or "wawancara")
        scenario: Scenario = (
            "presentasi" if raw_scenario in ("presentasi", "sidang") else "wawancara"
        )
        style: Style = row["style"]
        posting_id = uuid.UUID(str(row["posting_id"])) if row.get("posting_id") else None
        posting_context = await self._load_posting_context(user_id, posting_id)
        question_bank = build_question_bank(scenario, posting_context)

        admin = self._require_admin()
        db_turns = await admin.select(
            "practice_turns",
            params={
                "session_id": f"eq.{session_id}",
                "user_id": f"eq.{user_id}",
                "order": "turn_index.asc",
                "select": "turn_index,role,text,metrics",
            },
        )
        history: list[PracticeTurnRecord] = []
        metrics: list[TurnMetrics] = []
        user_turns = 0
        for item in db_turns:
            m_raw = item.get("metrics")
            turn_m = TurnMetrics.model_validate(m_raw) if isinstance(m_raw, dict) else None
            record = PracticeTurnRecord(
                turn_index=int(item["turn_index"]),
                role=item["role"],
                text=str(item["text"]),
                metrics=turn_m,
            )
            history.append(record)
            if record.role == "user":
                user_turns += 1
                if turn_m is not None:
                    metrics.append(turn_m)

        has_consent = await self._has_transcript_consent(user_id)
        restored = _SessionRuntime(
            user_id=user_id,
            scenario=scenario,
            style=style,
            posting_context=posting_context,
            question_bank=question_bank,
            store_transcript=bool(db_turns and has_consent),
            history=history,
            metrics=metrics,
            user_turns=user_turns,
            next_core_index=min(len(question_bank), user_turns + 1),
        )
        if not allow_ended:
            self._runtime[session_id] = restored
        return restored, row

    async def _record_usage(self, result: LLMResult, *, kind: str) -> None:
        if self._usage is None:
            return
        try:
            await self._usage.record(result, kind=kind)
        except UnknownModelPrice:
            # Custom model not in DEFAULT_PRICES: log warning but do not fail the session
            logger.warning("practice.unknown_model_price model=%s kind=%s", result.model, kind)
            return

    async def prepare_turn(
        self,
        session_id: uuid.UUID,
        user_id: uuid.UUID,
        *,
        transcript: str,
        metrics: TurnMetrics,
    ) -> AsyncIterator[str]:
        """Validate ownership/state/budget up front, then return the SSE async generator."""
        runtime, _row = await self._get_or_restore_runtime(
            session_id, user_id, allow_ended=False
        )
        will_finish = (
            runtime.user_turns + 1 >= MAX_USER_TURNS
            or runtime.next_core_index >= len(runtime.question_bank)
        )
        budget_ok = True
        if not will_finish and self._client is not None and self._usage is not None:
            try:
                await self._usage.ensure_budget()
            except BudgetExhausted:
                # Fall back gracefully to the deterministic question bank (B-10),
                # matching finish_session's rubric fallback.
                logger.warning("practice.turn_budget_exhausted_fallback")
                budget_ok = False

        cleaned_transcript = transcript.strip()
        if not cleaned_transcript:
            raise ProblemError(
                422,
                "validation_error",
                "Validation error",
                "Jawaban tidak boleh kosong.",
            )

        return self._stream_turn_events(
            session_id=session_id,
            user_id=user_id,
            runtime=runtime,
            transcript=cleaned_transcript,
            metrics=metrics,
            will_finish=will_finish,
            use_llm=budget_ok,
        )

    async def _stream_turn_events(
        self,
        *,
        session_id: uuid.UUID,
        user_id: uuid.UUID,
        runtime: _SessionRuntime,
        transcript: str,
        metrics: TurnMetrics,
        will_finish: bool,
        use_llm: bool = True,
    ) -> AsyncIterator[str]:
        admin = self._require_admin()
        user_turn_idx = len(runtime.history)
        user_record = PracticeTurnRecord(
            turn_index=user_turn_idx,
            role="user",
            text=transcript,
            metrics=metrics,
        )
        runtime.history.append(user_record)
        runtime.metrics.append(metrics)
        runtime.user_turns += 1

        if runtime.store_transcript:
            await admin.insert(
                "practice_turns",
                [
                    {
                        "session_id": str(session_id),
                        "user_id": str(user_id),
                        "turn_index": user_turn_idx,
                        "role": "user",
                        "text": transcript,
                        "metrics": metrics.model_dump(),
                    }
                ],
            )

        if will_finish:
            words = CLOSING_MESSAGE.split(" ")
            for idx, word in enumerate(words):
                yield _sse_event("token", {"text": word if idx == 0 else f" {word}"})
            closing_idx = len(runtime.history)
            runtime.history.append(
                PracticeTurnRecord(
                    turn_index=closing_idx, role="interviewer", text=CLOSING_MESSAGE
                )
            )
            if runtime.store_transcript:
                await admin.insert(
                    "practice_turns",
                    [
                        {
                            "session_id": str(session_id),
                            "user_id": str(user_id),
                            "turn_index": closing_idx,
                            "role": "interviewer",
                            "text": CLOSING_MESSAGE,
                            "metrics": None,
                        }
                    ],
                )
            yield _sse_event(
                "done",
                {
                    "question": CLOSING_MESSAGE,
                    "turn": runtime.user_turns,
                    "finished": True,
                },
            )
            return

        next_core = runtime.question_bank[
            min(runtime.next_core_index, len(runtime.question_bank) - 1)
        ]
        allow_followup = (
            runtime.followups_used < MAX_FOLLOWUPS
            and runtime.next_core_index < len(runtime.question_bank)
        )
        raw_chunks: list[str] = []
        is_followup = False
        model_name = self._dialog_model()

        if use_llm and self._client is not None:
            messages = build_interviewer_messages(
                scenario=runtime.scenario,
                style=runtime.style,
                question_bank=runtime.question_bank,
                history=runtime.history,
                next_core_question=next_core,
                posting_context=runtime.posting_context,
                allow_followup=allow_followup,
            )
            try:
                prefix_buf = ""
                prefix_resolved = False
                async for chunk in stream_next_question(
                    self._client, messages, model=model_name
                ):
                    raw_chunks.append(chunk)
                    if not prefix_resolved:
                        prefix_buf += chunk
                        stripped = prefix_buf.lstrip()
                        if len(stripped) < len(_FOLLOWUP_TAG) and _FOLLOWUP_TAG.startswith(
                            stripped.lower()
                        ):
                            continue
                        prefix_resolved = True
                        if stripped.lower().startswith(_FOLLOWUP_TAG):
                            is_followup = allow_followup
                            remainder = stripped[len(_FOLLOWUP_TAG) :].lstrip()
                            if remainder:
                                yield _sse_event("token", {"text": remainder})
                        else:
                            yield _sse_event("token", {"text": prefix_buf})
                    else:
                        yield _sse_event("token", {"text": chunk})
                if not prefix_resolved and prefix_buf:
                    yield _sse_event("token", {"text": prefix_buf})

                prompt_text = "\n".join(m["content"] for m in messages)
                output_text = "".join(raw_chunks)
                await self._record_usage(
                    LLMResult(
                        text=output_text,
                        model=model_name,
                        input_tokens=estimate_tokens(prompt_text),
                        output_tokens=estimate_tokens(output_text),
                    ),
                    kind="dialog",
                )
            except (LLMUnavailable, LLMResponseError):
                raw_chunks = []
                is_followup = False

        if not raw_chunks:
            # Deterministic question-bank fallback when LLM is off or unavailable
            words = next_core.split(" ")
            for idx, word in enumerate(words):
                piece = word if idx == 0 else f" {word}"
                raw_chunks.append(piece)
                yield _sse_event("token", {"text": piece})

        question = sanitize_question("".join(raw_chunks)) or next_core
        if is_followup:
            runtime.followups_used += 1
        else:
            runtime.next_core_index = min(
                len(runtime.question_bank), runtime.next_core_index + 1
            )
        next_idx = len(runtime.history)
        runtime.history.append(
            PracticeTurnRecord(turn_index=next_idx, role="interviewer", text=question)
        )
        if runtime.store_transcript:
            await admin.insert(
                "practice_turns",
                [
                    {
                        "session_id": str(session_id),
                        "user_id": str(user_id),
                        "turn_index": next_idx,
                        "role": "interviewer",
                        "text": question,
                        "metrics": None,
                    }
                ],
            )

        finished_after = runtime.user_turns >= MAX_USER_TURNS
        yield _sse_event(
            "done",
            {
                "question": question,
                "turn": runtime.user_turns,
                "finished": finished_after,
            },
        )

    async def finish_session(
        self, session_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict[str, Any]:
        admin = self._require_admin()
        runtime, row = await self._get_or_restore_runtime(
            session_id, user_id, allow_ended=True
        )
        if row.get("ended_at") is not None and isinstance(row.get("summary"), dict):
            self._runtime.pop(session_id, None)
            return {
                "session_id": session_id,
                "summary": PracticeSummary.model_validate(row["summary"]).model_dump(),
            }

        rubric = fallback_rubric(runtime.scenario)
        if self._client is not None:
            budget_ok = True
            if self._usage is not None:
                try:
                    await self._usage.ensure_budget()
                except BudgetExhausted:
                    budget_ok = False
            if budget_ok:
                try:
                    rubric, results = await evaluate_rubric(
                        self._client,
                        runtime.scenario,
                        runtime.history,
                        model=self._dialog_model(),
                    )
                    for item in results:
                        await self._record_usage(item, kind="rubric")
                except (LLMUnavailable, LLMResponseError):
                    rubric = fallback_rubric(runtime.scenario)

        summary = build_summary(runtime.scenario, runtime.metrics, rubric)
        summary_dict = summary.model_dump()
        now_iso = datetime.now(UTC).isoformat()

        await admin.update(
            "practice_sessions",
            params={"id": f"eq.{session_id}", "user_id": f"eq.{user_id}"},
            values={"ended_at": now_iso, "summary": summary_dict},
        )
        # Wipe ephemeral in-memory transcript immediately upon finish
        self._runtime.pop(session_id, None)

        return {
            "session_id": session_id,
            "summary": summary_dict,
        }


__all__ = ["DAILY_SESSION_LIMIT", "MAX_CORE_QUESTIONS", "PracticeService"]
