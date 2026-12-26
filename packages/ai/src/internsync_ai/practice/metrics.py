"""Deterministic aggregation of client speech delivery metrics (docs/07 §5)."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from .types import TurnMetrics

IDEAL_WPM_MIN = 110.0
IDEAL_WPM_MAX = 165.0


def tempo_status(avg_wpm: float) -> str:
    if avg_wpm <= 0.0:
        return "belum_terukur"
    if avg_wpm < IDEAL_WPM_MIN:
        return "lambat"
    if avg_wpm > IDEAL_WPM_MAX:
        return "cepat"
    return "ideal"


def aggregate_metrics(turn_metrics: Sequence[TurnMetrics]) -> dict[str, Any]:
    """Aggregate per-turn WPM, fillers, pauses, and duration into docs/05 §5 shape."""
    turns_answered = len(turn_metrics)
    if turns_answered == 0:
        return {
            "tempo": {
                "avg_wpm": 0.0,
                "min_wpm": 0.0,
                "max_wpm": 0.0,
                "status": "belum_terukur",
            },
            "fillers": {"total": 0, "per_minute": 0.0},
            "pauses": {"total": 0, "avg_per_turn": 0.0},
            "duration_total_s": 0.0,
            "turns_answered": 0,
        }

    measured_wpm = [m.wpm for m in turn_metrics if m.wpm > 0.0]
    avg_wpm = round(sum(measured_wpm) / len(measured_wpm), 1) if measured_wpm else 0.0
    min_wpm = round(min(measured_wpm), 1) if measured_wpm else 0.0
    max_wpm = round(max(measured_wpm), 1) if measured_wpm else 0.0

    total_fillers = sum(m.fillers for m in turn_metrics)
    total_pauses = sum(m.pauses for m in turn_metrics)
    duration_total_s = round(sum(m.duration_s for m in turn_metrics), 1)
    minutes = duration_total_s / 60.0
    fillers_per_min = round(total_fillers / minutes, 2) if minutes > 0.0 else 0.0
    avg_pauses = round(total_pauses / turns_answered, 2)

    return {
        "tempo": {
            "avg_wpm": avg_wpm,
            "min_wpm": min_wpm,
            "max_wpm": max_wpm,
            "status": tempo_status(avg_wpm),
        },
        "fillers": {
            "total": total_fillers,
            "per_minute": fillers_per_min,
        },
        "pauses": {
            "total": total_pauses,
            "avg_per_turn": avg_pauses,
        },
        "duration_total_s": duration_total_s,
        "turns_answered": turns_answered,
    }
