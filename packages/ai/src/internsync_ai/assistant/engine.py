"""Unified Task-Oriented Assistant Engine (Tier A deterministic baseline, MAT-16)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .intents import (
    DEFAULT_CONFIDENCE_THRESHOLD,
    INTENT_SAFETY,
    ActionSafety,
    AssistantIntent,
    classify_intent_tier_a,
)
from .slang_normalizer import SlangReplacement, normalize_slang
from .slots import extract_slots


@dataclass(frozen=True)
class ActionStep:
    id: str
    label: str
    target_route: str | None = None


@dataclass(frozen=True)
class AssistantParseResult:
    intent: AssistantIntent
    raw_intent: AssistantIntent
    confidence: float
    needs_clarification: bool
    clarification_options: tuple[AssistantIntent, ...]
    normalized_text: str
    slang_replacements: tuple[SlangReplacement, ...]
    slots: dict[str, Any]
    safety_level: ActionSafety
    action_plan: tuple[ActionStep, ...]


def _safety_for(intent: AssistantIntent, slots: dict[str, Any]) -> ActionSafety:
    # Level 3 explicit confirmation when withdrawing an application (MAT-18).
    if intent == "move_application" and slots.get("target_status") == "withdrawn":
        return "sensitive_confirm"
    return INTENT_SAFETY[intent]


def _build_action_plan(intent: AssistantIntent, slots: dict[str, Any]) -> tuple[ActionStep, ...]:
    if intent == "out_of_scope":
        return (ActionStep(id="respond_oos", label="Menjelaskan batas lingkup asisten INTERNSYNC"),)
    if intent == "update_profile":
        return (
            ActionStep(id="parse", label="Memahami pembaruan profil"),
            ActionStep(
                id="save_profile",
                label="Menyimpan perubahan ke profilmu (bisa diurungkan)",
            ),
            ActionStep(
                id="navigate",
                label="Menampilkan ringkasan profil",
                target_route="/akun#ringkasan-profil",
            ),
        )
    if intent == "add_experience":
        return (
            ActionStep(id="parse", label="Membaca detail pengalaman"),
            ActionStep(id="save_exp", label="Menambahkan pengalaman ke profilmu"),
            ActionStep(
                id="navigate",
                label="Membuka daftar pengalaman di profil",
                target_route="/akun#ringkasan-profil",
            ),
        )
    if intent == "extract_posting":
        return (
            ActionStep(id="parse", label="Menyiapkan teks atau tautan lowongan"),
            ActionStep(id="extract", label="Membedah syarat lowongan lewat mesin ekstraksi"),
            ActionStep(id="navigate", label="Membuka Lembar Bedah", target_route="/hasil"),
        )
    if intent == "check_eligibility":
        return (
            ActionStep(id="lookup", label="Mencari lowongan terkait"),
            ActionStep(id="check", label="Menjalankan mesin kelayakan deterministik"),
            ActionStep(id="navigate", label="Membuka rincian kelayakan", target_route="/kelayakan"),
        )
    if intent == "list_urgent":
        return (
            ActionStep(id="query", label="Memeriksa lamaran bertenggat dekat di papanmu"),
            ActionStep(
                id="navigate",
                label="Menyorot tenggat dekat di Papan",
                target_route="/papan",
            ),
        )
    if intent == "move_application":
        return (
            ActionStep(id="validate", label="Memeriksa aturan perpindahan 1 langkah"),
            ActionStep(id="move", label="Memindahkan status kartu di Papan"),
            ActionStep(id="navigate", label="Membuka Papan Lamaran", target_route="/papan"),
        )
    if intent == "toggle_task":
        return (
            ActionStep(id="lookup", label="Mencari tugas di peta persiapan"),
            ActionStep(id="toggle", label="Memperbarui status centang tugas"),
        )
    if intent == "check_plan":
        return (
            ActionStep(id="lookup", label="Membaca sisa tugas peta persiapan"),
            ActionStep(id="navigate", label="Membuka Peta Persiapan", target_route="/peta"),
        )
    if intent == "navigate":
        route = str(slots.get("route") or "/beranda")
        return (
            ActionStep(id="navigate", label=f"Mengarahkan ke {route}", target_route=route),
        )
    if intent == "start_practice":
        return (
            ActionStep(id="prepare", label="Menyiapkan skenario Ruang Latihan"),
            ActionStep(id="navigate", label="Membuka Ruang Latihan", target_route="/latihan"),
        )
    if intent == "explain_feature":
        return (ActionStep(id="answer", label="Menjawab dari basis pengetahuan terverifikasi"),)
    if intent == "undo_last_action":
        return (ActionStep(id="undo", label="Mengembalikan perubahan data terakhir"),)
    return ()


def parse_utterance(
    raw_text: str,
    *,
    threshold: float = DEFAULT_CONFIDENCE_THRESHOLD,
) -> AssistantParseResult:
    """Parse student chat message into normalized text, intent, slots, and typed action plan."""
    utterance = normalize_slang(raw_text)
    cls = classify_intent_tier_a(utterance)
    needs_clarification = cls.intent != "out_of_scope" and cls.confidence < threshold

    slots = {} if needs_clarification or cls.intent == "out_of_scope" else extract_slots(
        utterance, cls.intent
    )
    safety = _safety_for(cls.intent, slots)
    clarification_options = (
        tuple(dict.fromkeys((cls.intent, *cls.top_alternatives)))[:3]
        if needs_clarification
        else ()
    )
    action_plan = () if needs_clarification else _build_action_plan(cls.intent, slots)

    return AssistantParseResult(
        intent=cls.intent,
        raw_intent=cls.intent,
        confidence=cls.confidence,
        needs_clarification=needs_clarification,
        clarification_options=clarification_options,
        normalized_text=utterance.normalized,
        slang_replacements=utterance.replacements,
        slots=slots,
        safety_level=safety,
        action_plan=action_plan,
    )
