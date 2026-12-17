"""Tests for the safe URL fetcher (docs/03 §3.1, docs/08)."""

from __future__ import annotations

import importlib
import socket

import httpx
import pytest

from internsync_ai.preprocess.fetch_url import FetchError, fetch_url

fetch_module = importlib.import_module("internsync_ai.preprocess.fetch_url")

ARTICLE_HTML = """<html><body><article>
<h1>Magang Public Relations</h1>
<p>PT Contoh Komunikasi membuka program magang Public Relations untuk mahasiswa
semester 5 ke atas dengan IPK minimal 3,00. Kandidat wajib melampirkan CV dan
portofolio, serta menguasai copywriting dan media relations.</p>
<p>Magang berlangsung selama tiga bulan di Jakarta Selatan dengan uang saku
bulanan dan sertifikat. Kirim lamaran sebelum 20 November 2026 melalui email
rekrutmen@contoh.co.id.</p>
</article></body></html>"""

LOGIN_HTML = """<html><body><article>
<p>Sign in to continue reading this job posting.</p>
<p>""" + ("Isi halaman login yang panjang. " * 20) + """</p>
</article></body></html>"""


def article_handler(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, html=ARTICLE_HTML)


def transport(handler) -> httpx.MockTransport:
    return httpx.MockTransport(handler)


@pytest.fixture(autouse=True)
def public_dns(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_getaddrinfo(host: str, port: int, **kwargs: object) -> list[tuple]:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))]

    monkeypatch.setattr(fetch_module.socket, "getaddrinfo", fake_getaddrinfo)


@pytest.mark.parametrize(
    "url",
    [
        "ftp://contoh.test/lowongan",
        "file:///etc/passwd",
        "http://",
        "http://user:pass@contoh.test/",
    ],
)
def test_rejects_invalid_urls(url: str) -> None:
    with pytest.raises(FetchError) as excinfo:
        fetch_url(url, transport=transport(article_handler))
    assert excinfo.value.code == "link_unreadable"
    assert excinfo.value.reason == "invalid_url"


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1/admin",
        "http://10.0.0.5/lowongan",
        "http://169.254.169.254/latest/meta-data",
        "http://[::1]/",
    ],
)
def test_rejects_private_literal_addresses(url: str) -> None:
    called = False

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        return httpx.Response(200, html=ARTICLE_HTML)

    with pytest.raises(FetchError) as excinfo:
        fetch_url(url, transport=transport(handler))
    assert excinfo.value.reason == "blocked_address"
    assert called is False


def test_rejects_hostname_resolving_to_private_ip(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        fetch_module, "_resolve_host", lambda host, port: ["10.0.0.5"]
    )
    with pytest.raises(FetchError) as excinfo:
        fetch_url("https://evil.test/lowongan", transport=transport(article_handler))
    assert excinfo.value.reason == "blocked_address"


def test_rejects_redirect_to_private_address() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(302, headers={"location": "http://127.0.0.1/rahasia"})

    with pytest.raises(FetchError) as excinfo:
        fetch_url("https://contoh.test/lowongan", transport=transport(handler))
    assert excinfo.value.reason == "blocked_address"
    assert len(calls) == 1


def test_stops_after_max_redirects() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"location": "/berikutnya"})

    with pytest.raises(FetchError) as excinfo:
        fetch_url(
            "https://contoh.test/lowongan",
            transport=transport(handler),
            max_redirects=3,
        )
    assert excinfo.value.reason == "too_many_redirects"


def test_extracts_article_text() -> None:
    text = fetch_url("https://contoh.test/lowongan", transport=transport(article_handler))
    assert "Magang Public Relations" in text
    assert len(text) >= fetch_module.MIN_CHARS


def test_rejects_login_page() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, html=LOGIN_HTML)

    with pytest.raises(FetchError) as excinfo:
        fetch_url("https://contoh.test/lowongan", transport=transport(handler))
    assert excinfo.value.reason in {"login_page", "too_short", "empty"}


def test_rejects_oversized_document() -> None:
    payload = b"<html><body><p>" + b"a" * fetch_module.MAX_BYTES + b"</p></body></html>"

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=payload, headers={"content-type": "text/html"})

    with pytest.raises(FetchError) as excinfo:
        fetch_url("https://contoh.test/lowongan", transport=transport(handler))
    assert excinfo.value.reason == "too_large"


def test_maps_timeout_and_http_errors() -> None:
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.TimeoutException("habis", request=request)

    with pytest.raises(FetchError) as timeout_error:
        fetch_url("https://contoh.test/lowongan", transport=transport(timeout_handler))
    assert timeout_error.value.reason == "timeout"

    def not_found(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404)

    with pytest.raises(FetchError) as http_error:
        fetch_url("https://contoh.test/lowongan", transport=transport(not_found))
    assert http_error.value.reason == "http_error"


def test_dns_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(host: str, port: int) -> list[str]:
        raise FetchError("dns_error", host)

    monkeypatch.setattr(fetch_module, "_resolve_host", fail)
    with pytest.raises(FetchError) as excinfo:
        fetch_url("https://tidak-ada.test/", transport=transport(article_handler))
    assert excinfo.value.reason == "dns_error"


def test_gaierror_is_mapped(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(*args: object, **kwargs: object) -> object:
        raise socket.gaierror("tidak ada host")

    monkeypatch.setattr(fetch_module.socket, "getaddrinfo", fail)
    with pytest.raises(FetchError) as excinfo:
        fetch_module._resolve_host("contoh.test", 80)
    assert excinfo.value.reason == "dns_error"