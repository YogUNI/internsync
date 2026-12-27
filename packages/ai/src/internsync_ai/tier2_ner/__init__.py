"""Tier 2 NER: BIO schema, span decoder, and optional ONNX CPU runner (docs/03 §3.3)."""

from .decoder import DEFAULT_MIN_CONFIDENCE, EntitySpan, decode_bio_tags, spans_to_fields
from .labels import BIO_LABELS, ENTITY_LABELS, ENTITY_TO_FIELD, FIELD_TO_ENTITY, ID2LABEL, LABEL2ID
from .onnx_runner import OnnxNerRunner, load_ner_model

__all__ = [
    "BIO_LABELS",
    "DEFAULT_MIN_CONFIDENCE",
    "ENTITY_LABELS",
    "ENTITY_TO_FIELD",
    "EntitySpan",
    "FIELD_TO_ENTITY",
    "ID2LABEL",
    "LABEL2ID",
    "OnnxNerRunner",
    "decode_bio_tags",
    "load_ner_model",
    "spans_to_fields",
]
