"""Tests for the eligibility engine: overall + soft skill score (docs/10 4.3)."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

import pytest

from internsync_ai.eligibility import (
    ENGINE_VERSION,
    Profile,
    Weights,
    evaluate,
    load_weights,
    overall_from,
    skill_breakdown,
    skill_score,
)
from internsync_ai.eligibility.types import CriterionResult
from internsync_ai.models import Evidence, Field, JobRequirements

FieldStatus = Literal["ditemukan", "tidak_disebutkan", "ambigu"]


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("USE_EMBEDDINGS", raising=False)


def field(value: Any, quote: str | None = None, status: FieldStatus = "ditemukan") -> Field[Any]:
    evidence = [Evidence(quote=quote)] if quote else []
    return Field(value=value, status=status, confidence=0.9, evidence=evidence)


def req(**fields: Any) -> JobRequirements:
    return JobRequirements(**fields)


def criterion(status: str) -> CriterionResult:
    return CriterionResult("min_semester", status, "x")  # type: ignore[arg-type]


# ------------------------------------------------------------------ weights


def test_default_weights_match_the_spec() -> None:
    weights = load_weights()
    assert weights.required_skill == 0.5
    assert weights.preferred_skill == 0.2
    assert weights.interest == 0.2
    assert weights.embedding_threshold == 0.74
    assert weights.embedding_model == "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    assert weights.embedding_enabled is False


def test_invalid_weights_are_rejected() -> None:
    with pytest.raises(ValueError):
        Weights(required_skill=-0.1)
    with pytest.raises(ValueError):
        Weights(embedding_threshold=1.5)


# ------------------------------------------------------------------ overall


def test_overall_rules() -> None:
    assert overall_from([criterion("pass"), criterion("pass")]) == "layak"
    assert overall_from([criterion("pass"), criterion("unknown")]) == "perlu_verifikasi"
    assert (
        overall_from([criterion("fail"), criterion("unknown"), criterion("pass")])
        == "belum_layak"
    )
    assert overall_from([criterion("pass"), criterion("not_applicable")]) == "layak"


# -------------------------------------------------------------------- soft


def test_exact_skill_scores_one() -> None:
    items = skill_breakdown(
        Profile(skills=("excel",)),
        req(required_skills=field(["Excel"])),
        Weights(),
    )
    assert items[0].match == 1.0
    assert items[0].via == "exact"
    assert items[0].weight == 0.5


def test_alias_skill_scores_one_via_alias() -> None:
    items = skill_breakdown(
        Profile(skills=("Ms Excel",)),
        req(required_skills=field(["spreadsheet"])),
        Weights(),
    )
    assert items[0].match == 1.0
    assert items[0].via == "alias"


def test_missing_skill_scores_zero() -> None:
    items = skill_breakdown(
        Profile(skills=("excel",)),
        req(required_skills=field(["sql"])),
        Weights(),
    )
    assert (items[0].match, items[0].via) == (0.0, "none")


def test_weighted_score_combines_required_preferred_and_interest() -> None:
    items = skill_breakdown(
        Profile(skills=("excel",), interests=("Ilmu Komunikasi",)),
        req(
            required_skills=field(["Excel"]),
            preferred_skills=field(["figma"]),
            field_area=field("Public Relations"),
        ),
        Weights(),
    )
    assert [(item.skill, item.weight, item.match, item.via) for item in items] == [
        ("Excel", 0.5, 1.0, "exact"),
        ("figma", 0.2, 0.0, "none"),
        ("Public Relations", 0.2, 1.0, "interest"),
    ]
    assert skill_score(items) == pytest.approx(0.7778)


def test_preferred_duplicate_of_required_is_not_counted_twice() -> None:
    items = skill_breakdown(
        Profile(skills=("excel",)),
        req(required_skills=field(["excel"]), preferred_skills=field(["Ms Excel"])),
        Weights(),
    )
    assert len(items) == 1


def test_interest_matches_through_major_alias() -> None:
    items = skill_breakdown(
        Profile(interests=("Ilmu Komunikasi",)),
        req(field_area=field("Public Relations")),
        Weights(),
    )
    assert items[0].match == 1.0
    assert items[0].via == "interest"


def test_interest_mismatch_scores_zero() -> None:
    items = skill_breakdown(
        Profile(interests=("Desain Grafis",)),
        req(field_area=field("Akuntansi")),
        Weights(),
    )
    assert (items[0].match, items[0].via) == (0.0, "none")


def test_unstated_field_area_adds_no_item() -> None:
    items = skill_breakdown(Profile(interests=("Ilmu Komunikasi",)), req(), Weights())
    assert items == []
    assert skill_score(items) == 0.0


# --------------------------------------------------------------- embeddings


def test_embeddings_are_ignored_when_disabled() -> None:
    calls: list[str] = []

    def embed(text: str) -> list[float]:
        calls.append(text)
        return [1.0, 0.0]

    items = skill_breakdown(
        Profile(skills=("basis data relasional",)),
        req(required_skills=field(["sql"])),
        Weights(),
        embed_fn=embed,
    )
    assert items[0].match == 0.0
    assert calls == []


def test_embeddings_score_half_above_threshold_and_cache() -> None:
    vectors = {"sql": [1.0, 0.0], "basis data relasional": [0.95, 0.05]}
    calls: list[str] = []

    def embed(text: str) -> list[float]:
        calls.append(text)
        return vectors[text]

    items = skill_breakdown(
        Profile(skills=("basis data relasional", "basis data relasional")),
        req(required_skills=field(["sql", "SQL"])),
        Weights(embedding_enabled=True),
        embed_fn=embed,
    )
    assert all(item.match == 0.5 and item.via == "embedding" for item in items)
    assert sorted(calls) == ["basis data relasional", "sql"]  # cached per unique term


def test_embeddings_below_threshold_score_zero() -> None:
    vectors = {"sql": [1.0, 0.0], "basis data relasional": [0.0, 1.0]}

    def embed(text: str) -> list[float]:
        return vectors[text]

    items = skill_breakdown(
        Profile(skills=("basis data relasional",)),
        req(required_skills=field(["sql"])),
        Weights(embedding_enabled=True),
        embed_fn=embed,
    )
    assert items[0].match == 0.0
    assert items[0].via == "none"


def test_env_flag_enables_embeddings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("USE_EMBEDDINGS", "1")
    vectors = {"sql": [1.0, 0.0], "basis data relasional": [1.0, 0.0]}

    items = skill_breakdown(
        Profile(skills=("basis data relasional",)),
        req(required_skills=field(["sql"])),
        Weights(embedding_enabled=False),
        embed_fn=lambda text: vectors[text],
    )
    assert items[0].via == "embedding"


# ---------------------------------------------------------------- evaluate


def test_evaluate_combines_hard_and_soft() -> None:
    profile = Profile(
        semester=6,
        gpa=3.5,
        program_name="Sistem Informasi",
        documents_owned=("cv",),
        skills=("excel",),
        interests=("Public Relations",),
    )
    posting = req(
        min_semester=field(5),
        accepted_majors=field(["Teknik Informatika"]),
        min_gpa=field(3.0),
        required_documents=field(["cv"]),
        required_skills=field(["excel"]),
        field_area=field("Public Relations"),
    )
    result = evaluate(profile, posting)
    assert result.overall == "layak"
    assert result.engine_version == ENGINE_VERSION == "e1"
    assert [c.criterion for c in result.criteria] == [
        "min_semester",
        "accepted_majors",
        "min_gpa",
        "document:cv",
    ]
    assert result.skill_score == pytest.approx(1.0)
    assert len(result.skill_breakdown) == 2


def test_evaluate_unknown_profile_needs_verification() -> None:
    result = evaluate(Profile(), req(min_semester=field(5)))
    assert result.overall == "perlu_verifikasi"
    assert result.skill_score == 0.0
    assert result.skill_breakdown == []


def test_evaluate_fail_dominates_unknown() -> None:
    result = evaluate(
        Profile(semester=3, gpa=3.5, program_name="Manajemen"),
        req(min_semester=field(5), accepted_majors=field(["Ilmu Komunikasi"])),
    )
    assert result.overall == "belum_layak"


def test_evaluate_is_deterministic() -> None:
    profile = Profile(skills=("Ms Excel", "Canva"), interests=("Public Relations",))
    posting = req(
        required_skills=field(["excel", "copywriting"]),
        preferred_skills=field(["canva"]),
        field_area=field("Public Relations"),
    )
    first = evaluate(profile, posting)
    second = evaluate(profile, posting)
    assert first == second


def test_engine_does_not_import_llm() -> None:
    root = Path(__file__).resolve().parents[1] / "src" / "internsync_ai" / "eligibility"
    for path in root.glob("*.py"):
        source = path.read_text(encoding="utf-8")
        assert "LLMClient" not in source
        assert "internsync_ai.llm" not in source
        assert "openai" not in source.lower()