"""Tests for PII redaction (docs/08)."""

from __future__ import annotations

from internsync_ai.preprocess.pii import redact_pii


def test_redacts_email() -> None:
    assert redact_pii("Kirim ke rekrutmen@contoh.co.id ya.") == (
        "Kirim ke [EMAIL] ya."
    )


def test_redacts_international_phone() -> None:
    assert redact_pii("Hubungi +6281234567890.") == "Hubungi [TELEPON]."


def test_redacts_local_phone() -> None:
    assert redact_pii("WA 081234567890 tersedia.") == "WA [TELEPON] tersedia."


def test_redacts_labelled_nim() -> None:
    assert redact_pii("NIM: 2023123456 atas nama Yoga") == (
        "NIM: [NIM] atas nama Yoga"
    )


def test_redacts_nik() -> None:
    assert redact_pii("NIK 3201012501990001 terdaftar.") == "NIK [NIK] terdaftar."


def test_keeps_regular_numbers() -> None:
    text = "Semester 5, IPK 3,25, tenggat 2026, minimal 1500 karakter."
    assert redact_pii(text) == text


def test_redaction_is_idempotent() -> None:
    text = "Email a@b.co dan WA 081234567890."
    once = redact_pii(text)
    assert redact_pii(once) == once


def test_redacts_multiple_kinds() -> None:
    text = "NIM: 2023123456, email budi@kampus.ac.id, HP 081298765432."
    assert redact_pii(text) == "NIM: [NIM], email [EMAIL], HP [TELEPON]."