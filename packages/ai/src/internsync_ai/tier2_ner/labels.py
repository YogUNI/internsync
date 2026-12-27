"""BIO entity label definitions for Tier 2 NER (docs/03 §3.3)."""

from __future__ import annotations

ENTITY_LABELS: tuple[str, ...] = (
    "POSITION",
    "COMPANY",
    "FIELD",
    "LOCATION",
    "DURATION",
    "DEADLINE",
    "MIN_SEMESTER",
    "MIN_GPA",
    "MAJOR",
    "DOCUMENT",
    "SKILL_REQUIRED",
    "SKILL_PREFERRED",
    "BENEFIT",
    "CONTACT",
)

BIO_LABELS: tuple[str, ...] = (
    "O",
    *[f"{prefix}-{entity}" for entity in ENTITY_LABELS for prefix in ("B", "I")],
)

LABEL2ID: dict[str, int] = {label: idx for idx, label in enumerate(BIO_LABELS)}
ID2LABEL: dict[int, str] = {idx: label for idx, label in enumerate(BIO_LABELS)}

# Maps each NER entity label to its target JobRequirements field name.
ENTITY_TO_FIELD: dict[str, str] = {
    "POSITION": "position",
    "COMPANY": "company",
    "FIELD": "field_area",
    "LOCATION": "location",
    "DURATION": "duration_months",
    "DEADLINE": "deadline",
    "MIN_SEMESTER": "min_semester",
    "MIN_GPA": "min_gpa",
    "MAJOR": "accepted_majors",
    "DOCUMENT": "required_documents",
    "SKILL_REQUIRED": "required_skills",
    "SKILL_PREFERRED": "preferred_skills",
    "BENEFIT": "benefits",
    "CONTACT": "contact",
}

FIELD_TO_ENTITY: dict[str, str] = {field: entity for entity, field in ENTITY_TO_FIELD.items()}
