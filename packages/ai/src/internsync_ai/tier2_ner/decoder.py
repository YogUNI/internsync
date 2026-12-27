"""BIO tag decoding and span-to-Field conversion for Tier 2 NER (docs/03 §3.3)."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from internsync_ai.models import Evidence, Field
from internsync_ai.normalize.dates import parse_date
from internsync_ai.normalize.documents import extract_documents, normalize_document
from internsync_ai.normalize.duration import parse_duration
from internsync_ai.normalize.ipk import parse_min_gpa
from internsync_ai.normalize.majors import extract_majors, normalize_major
from internsync_ai.normalize.semester import parse_min_semester
from internsync_ai.normalize.skills import normalize_skill

from .labels import ENTITY_TO_FIELD

DEFAULT_MIN_CONFIDENCE = 0.65

_LIST_ENTITIES: frozenset[str] = frozenset(
    {"MAJOR", "DOCUMENT", "SKILL_REQUIRED", "SKILL_PREFERRED", "BENEFIT"}
)


@dataclass(frozen=True)
class EntitySpan:
    """One contiguous character span predicted by a Tier 2 NER model."""

    label: str
    start: int
    end: int
    text: str
    score: float = 1.0


def decode_bio_tags(
    text: str,
    offsets: Sequence[tuple[int, int]],
    tags: Sequence[str],
    scores: Sequence[float] | None = None,
) -> list[EntitySpan]:
    """Merge token-level BIO predictions and character offsets into contiguous `EntitySpan`s."""
    if len(offsets) != len(tags):
        raise ValueError("panjang offsets dan tags harus sama")
    token_scores = list(scores) if scores is not None else [1.0] * len(tags)
    if len(token_scores) != len(tags):
        raise ValueError("panjang scores dan tags harus sama")

    spans: list[EntitySpan] = []
    cur_label: str | None = None
    cur_start = 0
    cur_end = 0
    cur_scores: list[float] = []

    def _flush() -> None:
        nonlocal cur_label, cur_start, cur_end, cur_scores
        if cur_label is not None and cur_end > cur_start:
            snippet = text[cur_start:cur_end].strip()
            if snippet:
                # Adjust offsets tightly to stripped snippet
                lead = text[cur_start:cur_end].find(snippet)
                adj_start = cur_start + max(0, lead)
                adj_end = adj_start + len(snippet)
                avg_score = sum(cur_scores) / len(cur_scores) if cur_scores else 0.0
                spans.append(
                    EntitySpan(
                        label=cur_label,
                        start=adj_start,
                        end=adj_end,
                        text=snippet,
                        score=round(float(avg_score), 4),
                    )
                )
        cur_label = None
        cur_start = 0
        cur_end = 0
        cur_scores = []

    for (start, end), tag, score in zip(offsets, tags, token_scores, strict=True):
        if end <= start:
            # Special tokens ([CLS], [SEP], padding) have (0, 0) offsets.
            continue
        if tag == "O" or "-" not in tag:
            _flush()
            continue

        prefix, entity = tag.split("-", 1)
        if prefix == "B" or cur_label != entity:
            _flush()
            cur_label = entity
            cur_start = start
            cur_end = end
            cur_scores = [score]
        else:
            cur_end = max(cur_end, end)
            cur_scores.append(score)

    _flush()
    return spans


def _evidence_for(span: EntitySpan) -> Evidence:
    return Evidence(quote=span.text, start=span.start, end=span.end)


def _convert_scalar_entity(
    entity: str,
    span: EntitySpan,
    *,
    today: date | None = None,
) -> Field[Any] | None:
    ev = [_evidence_for(span)]
    conf = max(0.0, min(1.0, span.score))

    if entity == "MIN_SEMESTER":
        parsed_sem = parse_min_semester(span.text)
        if parsed_sem.value is None:
            return None
        return Field(
            value=parsed_sem.value,
            status=parsed_sem.status,
            confidence=conf,
            evidence=ev,
        )

    if entity == "MIN_GPA":
        parsed_gpa = parse_min_gpa(span.text)
        if parsed_gpa.status == "tidak_disebutkan":
            return None
        return Field(
            value=parsed_gpa.value,
            status=parsed_gpa.status,
            confidence=conf,
            evidence=ev,
        )

    if entity == "DURATION":
        dur = parse_duration(span.text)
        if dur is None:
            return None
        return Field(
            value=dur.months,
            status="ambigu" if dur.ambiguous else "ditemukan",
            confidence=conf,
            evidence=ev,
        )

    if entity == "DEADLINE":
        parsed_dt = parse_date(span.text, today=today)
        if parsed_dt is None:
            return None
        return Field(
            value=parsed_dt.value.isoformat(),
            status="ambigu" if parsed_dt.ambiguous else "ditemukan",
            confidence=conf,
            evidence=ev,
        )

    cleaned = span.text.strip(" \t.,;:-–—")
    if not cleaned:
        return None
    return Field(value=cleaned, status="ditemukan", confidence=conf, evidence=ev)


def _convert_list_entity(entity: str, spans: Sequence[EntitySpan]) -> Field[Any] | None:
    values: list[str] = []
    evidence: list[Evidence] = []
    scores: list[float] = []

    for span in spans:
        extracted: list[str] = []
        if entity == "DOCUMENT":
            doc = normalize_document(span.text)
            extracted = [doc] if doc else extract_documents(span.text)
        elif entity == "MAJOR":
            major = normalize_major(span.text)
            extracted = [major] if major else extract_majors(span.text)
            if not extracted:
                extracted = [span.text.strip().lower()]
        elif entity in {"SKILL_REQUIRED", "SKILL_PREFERRED"}:
            skill = normalize_skill(span.text)
            extracted = [skill] if skill else [span.text.strip().lower()]
        else:  # BENEFIT
            cleaned = span.text.strip(" \t•-*·")
            if cleaned:
                extracted = [cleaned]

        added = [item for item in extracted if item and item not in values]
        if added:
            values.extend(added)
            evidence.append(_evidence_for(span))
            scores.append(span.score)

    if not values:
        return None
    avg_conf = round(sum(scores) / len(scores), 4) if scores else 0.0
    return Field(
        value=values,
        status="ditemukan",
        confidence=max(0.0, min(1.0, avg_conf)),
        evidence=evidence,
    )


def spans_to_fields(
    spans: Sequence[EntitySpan],
    *,
    min_confidence: float = DEFAULT_MIN_CONFIDENCE,
    today: date | None = None,
) -> dict[str, Field[Any]]:
    """Convert filtered NER entity spans into normalized `JobRequirements` field dicts."""
    grouped: dict[str, list[EntitySpan]] = defaultdict(list)
    for span in spans:
        if span.score < min_confidence:
            continue
        if span.label not in ENTITY_TO_FIELD:
            continue
        grouped[span.label].append(span)

    out: dict[str, Field[Any]] = {}
    for entity, entity_spans in grouped.items():
        field_name = ENTITY_TO_FIELD[entity]
        if entity in _LIST_ENTITIES:
            field_val = _convert_list_entity(entity, entity_spans)
        else:
            best = max(entity_spans, key=lambda s: s.score)
            field_val = _convert_scalar_entity(entity, best, today=today)
        if field_val is not None:
            out[field_name] = field_val
    return out
