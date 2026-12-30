"""Deterministic profile matching & Smart Keyword Radar for Eksplor Magang (ADR 0016 / G2.2)."""

from .matcher import keyword_relevance, rank_opportunities, score_opportunity
from .radar import build_smart_radar_links
from .types import (
    DOMAIN_LABELS,
    VALID_DOMAINS,
    MatchBreakdown,
    MatchLabel,
    OpportunityRecord,
    RadarLink,
    RankedOpportunity,
    StudentDiscoveryProfile,
)

__all__ = [
    "DOMAIN_LABELS",
    "VALID_DOMAINS",
    "MatchBreakdown",
    "MatchLabel",
    "OpportunityRecord",
    "RadarLink",
    "RankedOpportunity",
    "StudentDiscoveryProfile",
    "build_smart_radar_links",
    "keyword_relevance",
    "rank_opportunities",
    "score_opportunity",
]
