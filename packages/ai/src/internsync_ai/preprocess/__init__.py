"""Pre-processing for pasted postings (docs/03 §3.1)."""

from .clean import clean
from .fetch_url import FetchError, fetch_url
from .hash import normalize_for_hash, text_hash
from .language import detect_language
from .pii import redact_pii
from .segment import segment

__all__ = [
    "FetchError",
    "clean",
    "detect_language",
    "fetch_url",
    "normalize_for_hash",
    "redact_pii",
    "segment",
    "text_hash",
]