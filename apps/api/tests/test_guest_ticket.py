"""Unit tests for the guest ticket and hour counter (ADR 0005, docs/10 3.8)."""

from __future__ import annotations

import time

import jwt
import pytest

from app.errors import ProblemError
from app.guest_ticket import AUDIENCE, GuestTickets

SECRET = "unit-test-secret-that-is-32-bytes-ok!!"


def test_secret_is_required() -> None:
    with pytest.raises(ValueError):
        GuestTickets(secret="")


def test_ticket_round_trip() -> None:
    tickets = GuestTickets(secret=SECRET)
    token = tickets.encode({"position": {"value": "PR Intern"}}, "0.1.0")
    payload = tickets.decode(token)
    assert payload["result"]["position"]["value"] == "PR Intern"
    assert payload["pipeline_version"] == "0.1.0"
    assert payload["status"] == "needs_review"


def test_ticket_is_signed_and_audience_scoped() -> None:
    tickets = GuestTickets(secret=SECRET)
    token = tickets.encode({"position": None}, "0.1.0")
    claims = jwt.decode(token, SECRET, algorithms=["HS256"], audience=AUDIENCE)
    assert claims["exp"] - claims["iat"] == 60 * 60

    with pytest.raises(jwt.InvalidAudienceError):
        jwt.decode(token, SECRET, algorithms=["HS256"], audience="other")

    with pytest.raises(ProblemError) as tampered:
        GuestTickets(secret="different-secret-that-is-32-bytes!!").decode(token)
    assert tampered.value.status == 401


def test_expired_ticket_is_rejected() -> None:
    tickets = GuestTickets(secret=SECRET)
    expired = jwt.encode(
        {
            "aud": AUDIENCE,
            "iat": int(time.time()) - 7200,
            "exp": int(time.time()) - 3600,
            "ticket": {"result": {}},
        },
        SECRET,
        algorithm="HS256",
    )
    with pytest.raises(ProblemError) as excinfo:
        tickets.decode(expired)
    assert excinfo.value.status == 401
    assert "kedaluwarsa" in excinfo.value.detail


def test_ticket_without_result_is_rejected() -> None:
    tickets = GuestTickets(secret=SECRET)
    empty = jwt.encode(
        {
            "aud": AUDIENCE,
            "iat": int(time.time()),
            "exp": int(time.time()) + 600,
            "ticket": {},
        },
        SECRET,
        algorithm="HS256",
    )
    with pytest.raises(ProblemError) as excinfo:
        tickets.decode(empty)
    assert excinfo.value.status == 422


def test_guest_slots_are_capped_per_hour() -> None:
    tickets = GuestTickets(secret=SECRET, limit_per_hour=5)
    for _ in range(5):
        assert tickets.take_slot("203.0.113.7") is True
    assert tickets.take_slot("203.0.113.7") is False
    assert tickets.remaining("203.0.113.7") == 0

    # A different IP has its own bucket.
    assert tickets.take_slot("198.51.100.9") is True
    assert tickets.remaining("198.51.100.9") == 4


def test_slots_older_than_an_hour_free_up() -> None:
    tickets = GuestTickets(secret=SECRET, limit_per_hour=1)
    assert tickets.take_slot("192.0.2.5") is True
    assert tickets.take_slot("192.0.2.5") is False

    tickets._hits["192.0.2.5"] = [time.time() - 3601]
    assert tickets.take_slot("192.0.2.5") is True