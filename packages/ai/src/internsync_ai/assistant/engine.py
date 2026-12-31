"""Unified Task-Oriented Assistant Engine + Secondary Action Detector (MAT-16, MAT-23)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Literal

from .intents import (
    DEFAULT_CONFIDENCE_THRESHOLD,
    INTENT_SAFETY,
    ActionSafety,
    AssistantIntent,
    classify_intent_tier_a,
    is_prompt_injection,
)
from .slang_normalizer import SlangReplacement, normalize_slang
from .slots import extract_slots


@dataclass(frozen=True)
class ActionStep:
    id: str
    label: str
    target_route: str | None = None


SecondaryActionIntent = AssistantIntent | Literal["search_opportunities"]


@dataclass(frozen=True)
class SecondaryAction:
    """Actionable 1-click suggestion extracted alongside a consultation utterance."""

    intent: SecondaryActionIntent
    label: str
    description: str
    slots: dict[str, Any]
    safety_level: ActionSafety
    target_route: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "intent": self.intent,
            "label": self.label,
            "description": self.description,
            "slots": self.slots,
            "safety_level": self.safety_level,
            "target_route": self.target_route,
        }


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
    suggested_actions: tuple[SecondaryAction, ...] = ()
    prompt_injection_blocked: bool = False


_CLAUSE_SPLIT_RE = re.compile(
    r"(?:\b(?:sekalian|sama\s+tolong|terus\s+tolong|sambil|oh\s+iya|btw|juga\s+tolong)\b|[,;.!?]+)",
    re.IGNORECASE,
)

_PROFILE_MUTATION_CUE = re.compile(
    r"\b(ubah|perbarui|ganti|isi|atur|set|tambah|masukkan)\b.*\b"
    r"(profil|semester|ipk|prodi|skill|dokumen|tingkat\s+akhir)\b",
    re.IGNORECASE,
)
_PRACTICE_CUE = re.compile(
    r"\b(wawancara|interview|presentasi|grogi|latihan)\b",
    re.IGNORECASE,
)
_SEARCH_OPPORTUNITIES_CUE = re.compile(
    r"(?:\b(?:cari|cariin|carikan|cek|rekomendasi|rekomendasiin|tampilkan|lihat)\b"
    r".{0,24}\b(?:lowongan|loker|peluang\s+magang)\b"
    r"|\b(?:lowongan|loker)\s+(?:yang\s+)?(?:cocok|sesuai|terbaru|remote|hybrid)\b)",
    re.IGNORECASE,
)
_URGENT_CUE = re.compile(
    r"\b(tenggat\s+dekat|tenggat\s+mepet|hampir\s+tutup|cek\s+tenggat)\b",
    re.IGNORECASE,
)
_NAVIGATE_CUE = re.compile(
    r"\b(buka|lihat|ke\s+halaman)\s+(?:halaman\s+)?(papan|beranda|profil|akun|latihan|privasi)\b",
    re.IGNORECASE,
)


def _safety_for(intent: AssistantIntent, slots: dict[str, Any]) -> ActionSafety:
    # Level 3 explicit confirmation when withdrawing an application (MAT-18).
    if intent == "move_application" and slots.get("target_status") == "withdrawn":
        return "sensitive_confirm"
    return INTENT_SAFETY[intent]


def _format_profile_summary(slots: dict[str, Any]) -> str:
    parts: list[str] = []
    if "program_name" in slots:
        parts.append(f"prodi {slots['program_name']}")
    if "semester" in slots:
        parts.append(f"semester {slots['semester']}")
    if "gpa" in slots:
        parts.append(f"IPK {slots['gpa']:.2f}".replace(".", ","))
    if slots.get("final_year"):
        parts.append("tingkat akhir")
    skills = slots.get("skills_add")
    if isinstance(skills, list) and skills:
        parts.append(f"skill {', '.join(str(s) for s in skills[:3])}")
    docs = slots.get("documents_add")
    if isinstance(docs, list) and docs:
        parts.append(f"dokumen {', '.join(str(d) for d in docs[:3])}")
    return ", ".join(parts) if parts else "data profilmu"


def detect_secondary_actions(
    raw_text: str,
    *,
    primary_intent: AssistantIntent,
) -> tuple[SecondaryAction, ...]:
    """Extract 1-click secondary actions embedded in consultation/curhat messages (MAT-23).

    Never auto-executes mutations: returns typed action cards for user 1-click approval.
    """
    if primary_intent not in {"career_consult", "explain_feature"}:
        return ()
    if is_prompt_injection(raw_text):
        return ()

    utterance = normalize_slang(raw_text)
    norm = utterance.normalized
    actions: list[SecondaryAction] = []
    seen_intents: set[SecondaryActionIntent] = set()

    # 1. Embedded profile update inside a consultation message
    #    e.g. "gw bingung mulai magang, sekalian ubah semester jadi 6 sama tambahin skill react"
    clauses = [c.strip() for c in _CLAUSE_SPLIT_RE.split(raw_text) if c.strip()]
    profile_slots: dict[str, Any] = {}
    if _PROFILE_MUTATION_CUE.search(norm):
        profile_slots = extract_slots(utterance, "update_profile")
    else:
        for clause in clauses:
            c_utt = normalize_slang(clause)
            if _PROFILE_MUTATION_CUE.search(c_utt.normalized):
                profile_slots.update(extract_slots(c_utt, "update_profile"))

    if profile_slots:
        seen_intents.add("update_profile")
        summary = _format_profile_summary(profile_slots)
        actions.append(
            SecondaryAction(
                intent="update_profile",
                label="Perbarui profil sekarang",
                description=f"Simpan {summary} ke profilmu (bisa diurungkan 1 klik).",
                slots=profile_slots,
                safety_level="write_undoable",
                target_route="/akun#ringkasan-profil",
            )
        )

    # 2. Embedded urgent deadline check
    if "list_urgent" not in seen_intents and _URGENT_CUE.search(norm):
        urgent_slots = extract_slots(utterance, "list_urgent")
        seen_intents.add("list_urgent")
        actions.append(
            SecondaryAction(
                intent="list_urgent",
                label="Cek lamaran tenggat dekat",
                description="Buka Papan Lamaran dan sorot tenggat paling dekat.",
                slots=urgent_slots,
                safety_level="read_navigate",
                target_route="/papan",
            )
        )

    # 3. Embedded navigation request
    if "navigate" not in seen_intents and _NAVIGATE_CUE.search(norm):
        nav_slots = extract_slots(utterance, "navigate")
        route = str(nav_slots.get("route") or "/beranda")
        seen_intents.add("navigate")
        actions.append(
            SecondaryAction(
                intent="navigate",
                label=f"Buka {route}",
                description=f"Pindah langsung ke halaman {route}.",
                slots=nav_slots,
                safety_level="read_navigate",
                target_route=route,
            )
        )

    # 4. Embedded opportunity discovery request inside consultation (P1-5)
    #    e.g. "tolong cek lowongan yang cocok buat aku dong terus kasih tips biar lolos screening"
    if (
        "search_opportunities" not in seen_intents
        and (_SEARCH_OPPORTUNITIES_CUE.search(raw_text) or _SEARCH_OPPORTUNITIES_CUE.search(norm))
        and not re.search(r"\b(tenggat|mepet|bedah|ekstrak)\b", norm, re.IGNORECASE)
    ):
        seen_intents.add("search_opportunities")
        actions.append(
            SecondaryAction(
                intent="search_opportunities",
                label="Cari Lowongan Cocok",
                description="Tampilkan peluang magang aktif yang dicocokkan dengan profilmu.",
                slots={},
                safety_level="read_navigate",
                target_route="/lowongan",
            )
        )

    # 5. Helpful bridge to Practice Room when consulting about interviews/nervousness/presentations
    #    (Never offers the removed "sidang" scenario in consultation cards.)
    if "start_practice" not in seen_intents and _PRACTICE_CUE.search(norm):
        practice_slots = extract_slots(utterance, "start_practice")
        scenario = str(practice_slots.get("scenario") or "wawancara")
        if scenario == "sidang":
            scenario = "wawancara"
            practice_slots = {**practice_slots, "scenario": "wawancara"}
        seen_intents.add("start_practice")
        actions.append(
            SecondaryAction(
                intent="start_practice",
                label=f"Coba Ruang Latihan ({scenario})",
                description="Simulasi tanya-jawab gratis tanpa menyimpan rekaman audio.",
                slots=practice_slots,
                safety_level="read_navigate",
                target_route="/latihan",
            )
        )

    return tuple(actions[:3])


def _build_action_plan(intent: AssistantIntent, slots: dict[str, Any]) -> tuple[ActionStep, ...]:
    if intent == "out_of_scope":
        return (ActionStep(id="respond_oos", label="Menjelaskan batas lingkup asisten INTERNSYNC"),)
    if intent == "career_consult":
        return (
            ActionStep(id="rag", label="Menelusuri referensi INTERNSYNC & persiapan magang"),
            ActionStep(id="answer", label="Menyusun saran praktis sesuai kondisimu"),
        )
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
    suggested_actions = (
        ()
        if needs_clarification or cls.prompt_injection_blocked
        else detect_secondary_actions(raw_text, primary_intent=cls.intent)
    )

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
        suggested_actions=suggested_actions,
        prompt_injection_blocked=cls.prompt_injection_blocked,
    )
