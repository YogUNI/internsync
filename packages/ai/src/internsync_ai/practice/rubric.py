"""End-of-session structured rubric evaluation (prompts/rubric.md, schema/rubric.schema.json)."""

from __future__ import annotations

import json
from collections.abc import Sequence
from functools import lru_cache
from typing import Any

from pydantic import ValidationError

from internsync_ai.llm import LLMClient, LLMResponseError, LLMResult
from internsync_ai.preprocess.pii import redact_pii
from internsync_ai.taxonomy import schema_dir
from internsync_ai.tier3_llm.prompt import prompts_dir

from .metrics import aggregate_metrics
from .personas import rubric_parts_for
from .types import (
    PracticeSummary,
    PracticeTurnRecord,
    RubricPart,
    RubricResult,
    Scenario,
    TurnMetrics,
)

MAX_RUBRIC_ATTEMPTS = 2


@lru_cache(maxsize=1)
def load_rubric_prompt() -> str:
    return (prompts_dir() / "rubric.md").read_text(encoding="utf-8")


@lru_cache(maxsize=1)
def rubric_schema() -> dict[str, Any]:
    path = schema_dir() / "rubric.schema.json"
    loaded: object = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(loaded, dict):
        raise ValueError("rubric.schema.json bukan objek")
    return {str(k): v for k, v in loaded.items()}


def _prompt_sections(template: str) -> tuple[str, str]:
    try:
        system_part = template.split("**Sistem**", 1)[1]
        system, user = system_part.split("**Pengguna**", 1)
    except IndexError as exc:  # pragma: no cover - guarded by tests
        raise ValueError("format prompts/rubric.md tidak dikenal") from exc
    return system.strip(), user.strip()


def render_rubric_prompt(
    *,
    scenario: Scenario,
    history: Sequence[PracticeTurnRecord],
) -> dict[str, str]:
    """Render system/user prompt treating transcript strictly as DATA."""
    system, user = _prompt_sections(load_rubric_prompt())
    expected_parts = ", ".join(rubric_parts_for(scenario))
    transcript_lines: list[str] = []
    for turn in history:
        speaker = "Penguji" if turn.role == "interviewer" else "Mahasiswa"
        raw_text = redact_pii(turn.text) if turn.role == "user" else turn.text
        safe_text = raw_text.replace('"""', '\\"\\"\\"')
        transcript_lines.append(f"{speaker}: {safe_text}")
    transcript = "\n".join(transcript_lines) or "(belum ada jawaban)"

    rendered_user = (
        user.replace("{{scenario}}", scenario)
        .replace("{{expected_parts}}", expected_parts)
        .replace("{{json_schema}}", json.dumps(rubric_schema(), ensure_ascii=False))
        .replace("{{transcript}}", transcript)
    )
    return {"system": system, "user": rendered_user}


def _extract_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned
        if cleaned.rstrip().endswith("```"):
            cleaned = cleaned.rstrip()[:-3]
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("tidak ada objek JSON rubrik")
    parsed: object = json.loads(cleaned[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("JSON rubrik bukan objek")
    return {str(k): v for k, v in parsed.items()}


def _align_parts(scenario: Scenario, raw_parts: Sequence[RubricPart]) -> list[RubricPart]:
    """Ensure the rubric returns the exact 4 expected parts for the scenario in order."""
    by_name = {part.name.strip().casefold(): part for part in raw_parts}
    aligned: list[RubricPart] = []
    for expected in rubric_parts_for(scenario):
        found = by_name.get(expected)
        if found is not None:
            aligned.append(
                RubricPart(name=expected, present=found.present, note=found.note.strip())
            )
        else:
            aligned.append(
                RubricPart(
                    name=expected,
                    present=0,
                    note="Belum terlihat jelas pada transkrip.",
                )
            )
    return aligned


def fallback_rubric(scenario: Scenario, *, reason: str | None = None) -> RubricResult:
    """Safe non-judgmental structural fallback if no answers or LLM unavailable."""
    note = reason or "Evaluasi otomatis belum tersedia; tinjau ulang struktur jawabanmu."
    parts = [RubricPart(name=name, present=0, note=note) for name in rubric_parts_for(scenario)]
    advice_map: dict[Scenario, str] = {
        "wawancara": (
            "Coba susun jawaban dengan pola STAR: jelaskan konteks singkat, "
            "peranmu, tindakan spesifik, lalu tutup dengan hasil terukur."
        ),
        "sidang": (
            "Pastikan tiap jawaban merujuk pertanyaan penelitian, alasan metode, "
            "temuan utama, dan satu keterbatasan secara ringkas."
        ),
        "presentasi": (
            "Mulai dari pesan inti, dukung dengan satu data konkret, lalu tutup "
            "dengan ajakan langkah berikutnya yang jelas."
        ),
    }
    return RubricResult(parts=parts, advice=advice_map[scenario])


async def evaluate_rubric(
    client: LLMClient,
    scenario: Scenario,
    history: Sequence[PracticeTurnRecord],
    *,
    model: str | None = None,
) -> tuple[RubricResult, list[LLMResult]]:
    """Run structured rubric LLM call with 1 retry on invalid JSON/schema."""
    user_turns = [turn for turn in history if turn.role == "user" and turn.text.strip()]
    if not user_turns:
        return (
            fallback_rubric(scenario, reason="Belum ada jawaban yang tercatat pada sesi ini."),
            [],
        )

    schema = rubric_schema()
    prompt = render_rubric_prompt(scenario=scenario, history=history)
    results: list[LLMResult] = []
    last_error = ""

    for _attempt in range(MAX_RUBRIC_ATTEMPTS):
        result = await client.extract(schema, prompt, model=model)
        results.append(result)
        try:
            payload = _extract_json_object(result.text)
            validated = RubricResult.model_validate(payload)
            aligned = _align_parts(scenario, validated.parts)
            return RubricResult(parts=aligned, advice=validated.advice.strip()), results
        except (ValueError, ValidationError) as exc:
            last_error = str(exc).splitlines()[0]
            prompt = {
                **prompt,
                "user": (
                    prompt["user"]
                    + f"\n\nKesalahan validasi: {last_error}\n"
                    "Jawab ulang HANYA dengan JSON valid sesuai skema."
                ),
            }

    raise LLMResponseError(
        f"Rubrik latihan gagal setelah {MAX_RUBRIC_ATTEMPTS} percobaan: {last_error}"
    )


def build_summary(
    scenario: Scenario,
    turn_metrics: Sequence[TurnMetrics],
    rubric: RubricResult,
) -> PracticeSummary:
    """Combine delivery metrics and rubric structure into docs/05 §5 summary payload."""
    agg = aggregate_metrics(turn_metrics)
    score = sum(part.present for part in rubric.parts)
    total_parts = len(rubric.parts)
    notes_list = [f"{part.name}: {part.note}" for part in rubric.parts if part.note]
    return PracticeSummary(
        tempo=agg["tempo"],
        fillers=agg["fillers"],
        pauses=agg["pauses"],
        duration_total_s=agg["duration_total_s"],
        turns_answered=agg["turns_answered"],
        structure={
            "scenario": scenario,
            "score": score,
            "of": total_parts,
            "parts": [part.model_dump() for part in rubric.parts],
            "notes": "; ".join(notes_list),
        },
        advice=rubric.advice,
    )
