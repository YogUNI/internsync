"""Split long postings into overlapping windows (docs/03 §3.1)."""

from __future__ import annotations


def segment(text: str, max_tokens: int = 1500, overlap: int = 150) -> list[str]:
    """Split on word boundaries with `overlap` words shared between windows.

    Tokens are approximated by whitespace-separated words; the pipeline only
    needs stable, non-lossy windows for the LLM.
    """
    if max_tokens <= 0:
        raise ValueError("max_tokens harus > 0")
    if overlap < 0 or overlap >= max_tokens:
        raise ValueError("overlap harus 0 <= overlap < max_tokens")

    words = text.split()
    if not words:
        return []
    if len(words) <= max_tokens:
        return [" ".join(words)]

    windows: list[str] = []
    start = 0
    step = max_tokens - overlap
    while start < len(words):
        end = min(start + max_tokens, len(words))
        windows.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start += step

    return windows