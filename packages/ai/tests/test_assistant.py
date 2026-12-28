"""Unit tests for the Indonesian Conversational Assistant NLP engine (MAT-16)."""

from __future__ import annotations

from internsync_ai.assistant import (
    ALL_INTENTS,
    normalize_slang,
    parse_utterance,
)


def test_slang_normalizer_handles_abbreviations_stretching_typos_and_preserves_urls() -> None:
    res = normalize_slang("tlg cekin loker yg deadlinenya mepetttt dong https://bit.ly/MagangTI")
    assert "tolong" in res.tokens
    assert "cek" in res.tokens
    assert "lowongan" in res.tokens
    assert "tenggat" in res.tokens
    assert "dekat" in res.tokens
    assert "https://bit.ly/MagangTI" in res.tokens

    # Typo distance <= 1 on >= 5 letter domain word
    typo = normalize_slang("buka papn dan perbariu profl")
    assert "papan" not in typo.tokens  # len("papn") == 4, intentionally protected from short typo
    assert "perbarui" in typo.tokens
    assert "profil" in typo.tokens

    # Short technical acronyms are never corrupted
    acronyms = normalize_slang("gw anak ti skill sql go ui ux")
    assert "ti" in acronyms.tokens
    assert "sql" in acronyms.tokens
    assert "go" in acronyms.tokens


def test_parse_utterance_covers_all_12_intents_and_out_of_scope() -> None:
    assert len(ALL_INTENTS) == 13

    cases = [
        (
            "gw anak TI smt 6 ipk 3,84 skill nambah react sm fastapi",
            "update_profile",
            {"semester": 6, "gpa": 3.84, "program_name": "teknik informatika"},
        ),
        (
            "tambahin pengalaman magang frontend di PT Karya Digital Jan 2025 - Jun 2025",
            "add_experience",
            {"kind": "magang", "organization": "PT Karya Digital"},
        ),
        (
            "tolong bedah lowongan ini https://karir.contoh.id/intern-data",
            "extract_posting",
            {"source_type": "url", "url": "https://karir.contoh.id/intern-data"},
        ),
        (
            "gw layak gak buat lowongan PR tadi?",
            "check_eligibility",
            {},
        ),
        (
            "cek dong loker yg deadlinenya mepet dalam 5 hari",
            "list_urgent",
            {"days_threshold": 5},
        ),
        (
            "tlg pindahin loker PR intern ke dilamar",
            "move_application",
            {"target_status": "applied"},
        ),
        (
            "udah kelar bikin cv buat loker raksa",
            "toggle_task",
            {"done": True},
        ),
        (
            "apa aja yg blm gw kerjain buat loker ini?",
            "check_plan",
            {},
        ),
        (
            "buka halaman papan dong",
            "navigate",
            {"route": "/papan"},
        ),
        (
            "gas latihan interview gaya tegas buat posisi backend",
            "start_practice",
            {"scenario": "wawancara", "style": "tegas"},
        ),
        (
            "apakah profil dan IPK aku dikirim ke AI?",
            "explain_feature",
            {"topic": "privasi"},
        ),
        (
            "eh salah, batalin yg barusan dong",
            "undo_last_action",
            {},
        ),
        (
            "tolong buatin makalah tentang harga bitcoin hari ini dong",
            "out_of_scope",
            {},
        ),
    ]

    for text, expected_intent, expected_subset in cases:
        parsed = parse_utterance(text)
        assert parsed.intent == expected_intent, f"Failed on: {text!r} -> {parsed}"
        for key, value in expected_subset.items():
            assert parsed.slots.get(key) == value, f"Slot mismatch on {text!r}: {parsed.slots}"


def test_update_profile_extracts_canonical_skills_from_single_taxonomy() -> None:
    parsed = parse_utterance("update skill gw nambah reactjs, python, sama figma ya")
    assert parsed.intent == "update_profile"
    skills = set(parsed.slots.get("skills_add", []))
    assert {"react", "python", "figma"}.issubset(skills)


def test_withdrawing_application_is_marked_sensitive_confirm() -> None:
    parsed = parse_utterance("tolong tarik lamaran frontend intern ke ditarik")
    assert parsed.intent == "move_application"
    assert parsed.slots.get("target_status") == "withdrawn"
    assert parsed.safety_level == "sensitive_confirm"


def test_low_confidence_domain_message_requests_clarification_instead_of_acting() -> None:
    parsed = parse_utterance("magang")
    assert parsed.needs_clarification is True
    assert parsed.action_plan == ()
    assert len(parsed.clarification_options) >= 1


def test_batch_f4_general_slot_and_possessive_typo_regressions() -> None:
    gpa_formal = parse_utterance("Tolong perbarui IPK saya menjadi 3,65 pada profil.")
    assert gpa_formal.intent == "update_profile"
    assert gpa_formal.slots.get("gpa") == 3.65

    poss_typo = parse_utterance("cekin lowongan yg teggatnya dekat")
    assert poss_typo.intent == "list_urgent"
    assert poss_typo.slots.get("days_threshold") == 3

    pr_elig = parse_utterance("gw layak gak buat loker PR tadi?")
    assert pr_elig.intent == "check_eligibility"
    assert pr_elig.slots.get("posting_query") == "pr"

    nested_elig = parse_utterance("cek kelayakan aku untuk lowongan frontend intern")
    assert nested_elig.intent == "check_eligibility"
    assert nested_elig.slots.get("posting_query") == "frontend intern"

    mark_applied = parse_utterance("tandai lowongan data analyst sudah dilamar")
    assert mark_applied.intent == "move_application"
    assert mark_applied.slots.get("target_status") == "applied"
    assert mark_applied.slots.get("posting_query") == "data analyst"
