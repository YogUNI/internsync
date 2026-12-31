"""Hybrid Conversational Assistant Service with Smart Free-Form Escalation (MAT-23, MAT-25A).

Golden Rules enforced here:
- Rule #1: Eligibility decisions are never computed by the LLM.
- Rule #3: NEVER queries `public.profiles` or sends user profile DB rows to external AI.
  Only the user's PII-redacted consultation text + curated public KB chunks are sent.
- Rule #5/#6: Prompt-Injection Guard & Hard-OOS Guard run locally at Layer 1 (0 LLM calls).
  Optional `ASSISTANT_MODEL_PATH` ONNX INT8 router degrades cleanly to Tier A.
  Natural free-form student messages and multi-turn follow-ups seamlessly escalate to
  BM25 RAG + SSE LLM, with 100% graceful fallback to Local BM25 RAG when offline/exhausted.
"""

from __future__ import annotations

import json
import logging
import re
import time
from collections.abc import AsyncIterator, Mapping, Sequence
from typing import Any

from internsync_ai.assistant import (
    AssistantIntent,
    AssistantRouterFn,
    SecondaryAction,
    build_casual_social_reply,
    build_consult_messages,
    build_local_rag_reply,
    build_suggested_followups,
    detect_secondary_actions,
    is_deictic_page_query,
    is_hard_oos,
    is_prompt_injection,
    normalize_slang,
    parse_utterance,
    resolve_active_page,
    retrieve_kb,
)
from internsync_ai.llm import (
    BudgetExhausted,
    LLMClient,
    LLMResponseError,
    LLMResult,
    LLMUnavailable,
    UnknownModelPrice,
    UsageService,
)
from internsync_ai.practice.dialog import estimate_tokens

from app.config import Settings

logger = logging.getLogger(__name__)

_CONSULT_TEMPERATURE = 0.45

OUT_OF_SCOPE_MESSAGE = (
    "Hehe, maaf ya, topik itu di luar bahasan INTERNSYNC. Aku fokus nemenin persiapan "
    "magang dan karirmu. Kalau mau ngobrol soal CV ATS, portofolio, jalur MSIB/BUMN, "
    "wawancara STAR, atau cara pakai fitur INTERNSYNC, langsung gas tanya aja!"
)

PROMPT_INJECTION_MESSAGE = (
    "Eits, permintaan untuk mengubah aturan atau menampilkan instruksi sistem tidak bisa "
    "aku penuhi ya. Tapi kalau kamu mau diskusi soal persiapan magang, CV, wawancara, "
    "atau fitur INTERNSYNC, aku siap banget bantu!"
)

_ACTION_LABELS: dict[str, str] = {
    "update_profile": "Perbarui profil",
    "add_experience": "Tambah pengalaman",
    "extract_posting": "Bedah lowongan",
    "check_eligibility": "Cek kelayakan",
    "list_urgent": "Cek tenggat dekat",
    "move_application": "Pindahkan status lamaran",
    "toggle_task": "Centang tugas peta",
    "check_plan": "Lihat sisa tugas peta",
    "navigate": "Buka halaman",
    "start_practice": "Mulai Ruang Latihan",
    "undo_last_action": "Urungkan aksi terakhir",
}

_CASUAL_GREETING_RE = re.compile(
    r"^(?:(?:halo+|hai+|hey+|hi+|p+|yo+|oy+|oi+|pagi+|siang+|sore+|malam+|"
    r"selamat\s+(?:pagi|siang|sore|malam)|assalamualaikum|salam|"
    r"bro+|kak+|min+|bang+|cuy+|ges+|guys+|teman+|bestie+|"
    r"apa\s+kabar|gimana\s+kabar(?:nya)?|lagi\s+apa|makasih+|terima\s+kasih|"
    r"thanks+|thx+|oke+|ok+|sip+|mantap+|siap+|hehe+|wkwk+|haha+|ya+|nih+|dong+|"
    r"[^\w\s])\s*)+$",
    re.IGNORECASE,
)

_FREEFORM_QUESTION_CUE = re.compile(
    r"(?:\?|\b(?:gimana|gmn|gmna|bagaimana|wajar|boleh|mending|kira[\s-]*kira|"
    r"sebenernya|sebenarnya|panik|bingung|menurut|saran|tips|contoh|enaknya|"
    r"caranya|kenapa|apakah|bolehkah|kalo|kalau|terus|maksudnya|jelasin|ceritain|"
    r"takut|grogi|minder|kecepetan|telat|lulus|daftar|melamar|dipanggil|kabar|"
    r"gaji|uang\s+saku|remote|wfo|hybrid|portofolio|cv|magang|hrd|user|interview|"
    r"wawancara|sks|kp|pkl|msib|bumn|startup|korporat|berkas|surat|transkrip)\b)",
    re.IGNORECASE,
)


def _sse_event(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _chunk_text_words(text: str, words_per_chunk: int = 4) -> list[str]:
    """Split fallback local text into smooth SSE word chunks."""
    if not text:
        return []
    tokens = text.split(" ")
    chunks: list[str] = []
    for idx in range(0, len(tokens), words_per_chunk):
        piece = " ".join(tokens[idx : idx + words_per_chunk])
        chunks.append(piece if idx == 0 else f" {piece}")
    return chunks


def _last_user_context(history: Sequence[Mapping[str, str]] | None) -> str:
    if not history:
        return ""
    for turn in reversed(history):
        if turn.get("role") == "user":
            text = str(turn.get("content", "")).strip()
            if text:
                return text[:300]
    return ""


class AssistantService:
    """Orchestrates 3-path hybrid SSE streaming + Smart Free-Form Escalation."""

    def __init__(
        self,
        *,
        settings: Settings,
        client: LLMClient | None = None,
        usage: UsageService | None = None,
        router_model: AssistantRouterFn | None = None,
    ) -> None:
        self._settings = settings
        self._client = client
        self._usage = usage
        self._router_model = router_model

    def _dialog_model(self) -> str | None:
        model = (
            self._settings.llm_model_dialog or self._settings.llm_model_extract
        ).strip()
        return model or None

    async def _record_usage(self, result: LLMResult) -> None:
        if self._usage is None:
            return
        try:
            await self._usage.record(result, kind="assistant")
        except UnknownModelPrice:
            logger.warning("assistant.unknown_model_price model=%s", result.model)

    async def _stream_llm(
        self,
        messages: list[dict[str, str]],
        *,
        model: str,
        temperature: float = _CONSULT_TEMPERATURE,
    ) -> AsyncIterator[str]:
        assert self._client is not None
        stream_fn = getattr(self._client, "stream_chat", None)
        if callable(stream_fn):
            async for chunk in stream_fn(
                messages, model=model, temperature=temperature
            ):
                if chunk:
                    yield str(chunk)
            return
        result = await self._client.chat(
            messages, model=model, temperature=temperature
        )
        for piece in _chunk_text_words(result.text):
            yield piece

    def _route_intent(
        self,
        message: str,
        *,
        history: Sequence[Mapping[str, str]] | None = None,
    ) -> tuple[AssistantIntent, float, str, bool]:
        """Resolve intent with Layer-1 Guard, ONNX, Tier A, and Smart Free-Form Escalation."""
        if is_prompt_injection(message):
            return "out_of_scope", 0.99, "guard_l1", True

        tier_a = parse_utterance(message)
        if tier_a.prompt_injection_blocked:
            return "out_of_scope", 0.99, "guard_l1", True

        # Fast-path #0: Pure casual greeting or thank-you closing (0 RAG noise, < 50 ms)
        if build_casual_social_reply(message) is not None:
            return "career_consult", 0.90, "casual_greeting", False

        norm = tier_a.normalized_text or message
        hard_oos = is_hard_oos(message) or is_hard_oos(norm)
        if hard_oos and tier_a.intent == "out_of_scope":
            return "out_of_scope", 0.94, "guard_hard_oos", False

        has_history = bool(history and len(history) > 0)

        if self._router_model is not None:
            try:
                pred = self._router_model(norm)
                id2label = getattr(self._router_model, "id2label", {})
                supports_consult = "career_consult" in set(id2label.values())
                if (
                    not supports_consult
                    and tier_a.intent == "career_consult"
                    and tier_a.confidence >= 0.72
                ):
                    return tier_a.intent, tier_a.confidence, "tier_a", False
                if pred.intent != "out_of_scope" and not pred.needs_clarification:
                    return pred.intent, pred.confidence, f"onnx:{pred.model_id}", False
                # If ONNX returns OOS/low-confidence on non-hard-OOS free-form/follow-up text,
                # allow Smart Free-Form Escalation below instead of cutting off the student.
                if pred.intent == "out_of_scope" and hard_oos:
                    return "out_of_scope", pred.confidence, f"onnx:{pred.model_id}", False
            except Exception as exc:  # pragma: no cover - defensive runtime fallback
                logger.warning(
                    "assistant.onnx_route_fallback reason=%s", type(exc).__name__
                )

        # Direct confident web action -> keep Path 1 local action card (0 LLM)
        if (
            tier_a.intent not in {"career_consult", "explain_feature", "out_of_scope"}
            and not tier_a.needs_clarification
            and tier_a.confidence >= 0.72
        ):
            return tier_a.intent, tier_a.confidence, "tier_a", False

        if (
            tier_a.intent in {"career_consult", "explain_feature"}
            and not tier_a.needs_clarification
        ):
            return tier_a.intent, tier_a.confidence, "tier_a", False

        # Smart Free-Form Escalation #0: Warm casual greetings / thanks (0 stray RAG badges)
        if (
            _CASUAL_GREETING_RE.match(message.strip())
            or build_casual_social_reply(message) is not None
        ):
            return "career_consult", 0.86, "casual_greeting", False

        # Smart Free-Form Escalation #1: Multi-turn follow-up continuity
        # e.g. "terus contohnya gimana?", "maksudnya poin kedua apa?", "kalo di startup gimana?"
        if has_history and not hard_oos:
            return "career_consult", 0.78, "freeform_followup", False

        # Smart Free-Form Escalation #2: Natural, non-template student phrasing
        word_count = len(message.split())
        if not hard_oos and word_count >= 3:
            rag_probe = retrieve_kb(message, top_k=1, min_score=2.2)
            if rag_probe or _FREEFORM_QUESTION_CUE.search(message) or _FREEFORM_QUESTION_CUE.search(
                norm
            ):
                return "career_consult", 0.76, "freeform_rag", False

        return tier_a.intent, tier_a.confidence, "tier_a", False

    async def stream_chat(
        self,
        *,
        message: str,
        history: Sequence[Mapping[str, str]] | None = None,
        active_route: str | None = None,
    ) -> AsyncIterator[str]:
        """Yield SSE events (`thinking`, `sources`, `token`, `suggested_actions`, `done`)."""
        t0 = time.perf_counter()
        cleaned = message.strip()

        # Stage 1: Slang & informal morphology normalization
        utterance = normalize_slang(cleaned)
        yield _sse_event(
            "thinking",
            {
                "stage": "normalize",
                "label": "Memahami gaya bahasa pesanmu...",
                "normalized_text": utterance.normalized,
                "slang_count": len(utterance.replacements),
            },
        )

        # Stage 2: Layer-1 Guard, ONNX/Tier A, & Smart Free-Form Escalation
        intent, confidence, router_tag, injection_blocked = self._route_intent(
            cleaned, history=history
        )
        yield _sse_event(
            "thinking",
            {
                "stage": "route",
                "label": "Menentukan jalur jawaban terbaik...",
                "intent": intent,
                "router": router_tag,
            },
        )

        # Path 2: Hard Out-of-Scope or Prompt-Injection -> 100% local refusal, 0 LLM calls
        if intent == "out_of_scope":
            refusal = PROMPT_INJECTION_MESSAGE if injection_blocked else OUT_OF_SCOPE_MESSAGE
            followups = build_suggested_followups(
                cleaned,
                [],
                intent="out_of_scope",
                prompt_injection_blocked=injection_blocked,
            )
            for piece in _chunk_text_words(refusal):
                yield _sse_event("token", {"text": piece})
            yield _sse_event(
                "done",
                {
                    "intent": "out_of_scope",
                    "confidence": confidence,
                    "router": router_tag,
                    "used_llm": False,
                    "fallback_mode": "local_guard",
                    "prompt_injection_blocked": injection_blocked,
                    "sources": [],
                    "suggested_actions": [],
                    "suggested_followups": followups,
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                },
            )
            return

        # Path 1: Direct web action sent to /chat -> 0 LLM calls, return typed 1-click action card
        if intent not in {"career_consult", "explain_feature"}:
            parsed = parse_utterance(cleaned, threshold=0.0)
            action_label = _ACTION_LABELS.get(intent, "Jalankan aksi INTERNSYNC")
            target_route = (
                parsed.action_plan[-1].target_route
                if parsed.action_plan and parsed.action_plan[-1].target_route
                else None
            )
            action_card = SecondaryAction(
                intent=intent,
                label=action_label,
                description="Klik untuk menjalankan aksi ini langsung di aplikasi.",
                slots=parsed.slots,
                safety_level=parsed.safety_level,
                target_route=target_route,
            )
            actions_payload = [action_card.to_dict()]
            yield _sse_event("suggested_actions", {"actions": actions_payload})
            local_msg = (
                f"Siap, aku tangkap maksudmu untuk **{action_label}**. "
                "Klik tombol di bawah kalau mau langsung aku jalankan sekarang di aplikasi!"
            )
            for piece in _chunk_text_words(local_msg):
                yield _sse_event("token", {"text": piece})
            yield _sse_event(
                "done",
                {
                    "intent": intent,
                    "confidence": confidence,
                    "router": router_tag,
                    "used_llm": False,
                    "fallback_mode": "local_action",
                    "prompt_injection_blocked": False,
                    "sources": [],
                    "suggested_actions": actions_payload,
                    "suggested_followups": [],
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                },
            )
            return

        # Fast-path: pure greetings or thank-you closings (< 50 ms, 0 stray RAG/LLM hallucination)
        casual_reply = build_casual_social_reply(cleaned)
        if router_tag == "casual_greeting" and casual_reply is not None:
            suggested_followups = build_suggested_followups(cleaned, [], intent="career_consult")
            for piece in _chunk_text_words(casual_reply):
                yield _sse_event("token", {"text": piece})
            yield _sse_event(
                "done",
                {
                    "intent": "career_consult",
                    "confidence": confidence,
                    "router": "casual_greeting",
                    "used_llm": False,
                    "fallback_mode": "casual_greeting",
                    "prompt_injection_blocked": False,
                    "sources": [],
                    "suggested_actions": [],
                    "suggested_followups": suggested_followups,
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
                },
            )
            return

        # Path 3: career_consult / explain_feature / free-form follow-up -> Local BM25 RAG + SSE LLM
        yield _sse_event(
            "thinking",
            {
                "stage": "rag",
                "label": "Menelusuri referensi INTERNSYNC dan persiapan magang...",
            },
        )
        active_page = resolve_active_page(active_route)
        is_casual_greeting = bool(_CASUAL_GREETING_RE.match(cleaned))
        if is_casual_greeting:
            hits = []
        else:
            is_deictic = active_page is not None and is_deictic_page_query(cleaned)
            retrieval_query = cleaned
            if is_deictic and active_page is not None:
                retrieval_query = f"{active_page[1]['rag_hint']} {cleaned}"

            # P1-1: For short multi-turn follow-ups (non-deictic), proactively merge prior user
            # context into BM25 retrieval when the standalone short query lacks strong topic match
            # (prevents #12 "terus contoh kalimat pembukanya gimana?" from drifting to LinkedIn).
            is_short_followup = (
                bool(history)
                and not is_deictic
                and (router_tag == "freeform_followup" or len(cleaned.split()) <= 8)
            )
            if is_short_followup:
                prev_user = _last_user_context(history)
                raw_hits = retrieve_kb(retrieval_query, top_k=3, min_score=2.2)
                if (
                    prev_user
                    and not _CASUAL_GREETING_RE.match(prev_user)
                    and (not raw_hits or raw_hits[0].score < 8.0)
                ):
                    hits = retrieve_kb(f"{prev_user} {cleaned}", top_k=3, min_score=2.2)
                else:
                    hits = raw_hits
            else:
                hits = retrieve_kb(retrieval_query, top_k=3, min_score=2.2)
                if not hits and history:
                    prev_user = _last_user_context(history)
                    if prev_user and not _CASUAL_GREETING_RE.match(prev_user):
                        hits = retrieve_kb(f"{prev_user} {cleaned}", top_k=3, min_score=2.2)

        sources_payload = [hit.to_source_dict() for hit in hits]
        yield _sse_event("sources", {"items": sources_payload})

        yield _sse_event(
            "thinking",
            {
                "stage": "generate",
                "label": "Menyusun jawaban yang enak dibaca buat kamu...",
            },
        )

        # Extract any embedded secondary web actions in parallel (Multi-Intent Bridge)
        secondary = detect_secondary_actions(cleaned, primary_intent=intent)
        actions_payload = [act.to_dict() for act in secondary]

        used_llm = False
        fallback_mode: str | None = None
        streamed_chunks: list[str] = []

        can_try_llm = self._client is not None
        if can_try_llm and self._usage is not None:
            try:
                await self._usage.ensure_budget()
            except BudgetExhausted:
                can_try_llm = False
                fallback_mode = "budget_exhausted_local_rag"

        if can_try_llm and self._client is not None:
            model_name = self._dialog_model()
            if model_name is None:
                logger.warning("assistant.dialog_model_unconfigured fallback=local_rag")
                fallback_mode = "unconfigured_model_local_rag"
            else:
                messages = build_consult_messages(
                    cleaned,
                    hits,
                    history=history,
                    active_route=active_route,
                )
                try:
                    async for token in self._stream_llm(
                        messages, model=model_name, temperature=_CONSULT_TEMPERATURE
                    ):
                        streamed_chunks.append(token)
                        yield _sse_event("token", {"text": token})
                    if streamed_chunks:
                        used_llm = True
                        prompt_text = "\n".join(m["content"] for m in messages)
                        output_text = "".join(streamed_chunks)
                        await self._record_usage(
                            LLMResult(
                                text=output_text,
                                model=model_name,
                                input_tokens=estimate_tokens(prompt_text),
                                output_tokens=estimate_tokens(output_text),
                            )
                        )
                except (LLMUnavailable, LLMResponseError):
                    if not streamed_chunks:
                        fallback_mode = "llm_unavailable_local_rag"

        if not streamed_chunks:
            fallback_mode = fallback_mode or "local_rag"
            local_reply = build_local_rag_reply(cleaned, hits)
            for piece in _chunk_text_words(local_reply):
                yield _sse_event("token", {"text": piece})

        if actions_payload:
            yield _sse_event("suggested_actions", {"actions": actions_payload})

        suggested_followups = build_suggested_followups(cleaned, hits, intent=intent)

        yield _sse_event(
            "done",
            {
                "intent": intent,
                "confidence": confidence,
                "router": router_tag,
                "used_llm": used_llm,
                "fallback_mode": fallback_mode,
                "prompt_injection_blocked": False,
                "sources": sources_payload,
                "suggested_actions": actions_payload,
                "suggested_followups": suggested_followups,
                "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            },
        )


__all__ = [
    "OUT_OF_SCOPE_MESSAGE",
    "PROMPT_INJECTION_MESSAGE",
    "AssistantService",
]
