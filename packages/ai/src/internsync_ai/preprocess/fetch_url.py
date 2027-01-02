"""Fetch a public job URL safely (docs/03 §3.1, docs/08).

All failures surface as `FetchError` with `code="link_unreadable"` (docs/05);
`reason` carries the internal cause for logs and tests.
"""

from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urljoin, urlparse

import httpx
import trafilatura

MAX_REDIRECTS = 3
TIMEOUT_SECONDS = 10.0
MAX_BYTES = 2 * 1024 * 1024
MIN_CHARS = 200
LOGIN_MARKERS = ("sign in", "log in", "login", "masuk", "captcha", "password")
USER_AGENT = "INTERNSYNC/0.1 (+https://internsync.example)"


class FetchError(Exception):
    """A URL could not be turned into readable posting text."""

    code = "link_unreadable"

    def __init__(self, reason: str, detail: str = "") -> None:
        self.reason = reason
        super().__init__(detail or reason)


_ALLOWED_PORTS = {None, 80, 443}


def _check_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> None:
    if (
        isinstance(ip, ipaddress.IPv6Address)
        and ip.ipv4_mapped is not None
        and not ip.ipv4_mapped.is_global
    ):
        raise FetchError("blocked_address", str(ip))
    if not ip.is_global:
        raise FetchError("blocked_address", str(ip))


def _resolve_host(host: str, port: int) -> list[str]:
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise FetchError("dns_error", str(exc)) from None
    addresses = [str(info[4][0]).split("%")[0] for info in infos]
    if not addresses:
        raise FetchError("dns_error", host)
    return addresses


def _validate_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise FetchError("invalid_url", url)
    if parsed.username or parsed.password:
        raise FetchError("invalid_url", "kredensial di URL tidak diizinkan")
    try:
        explicit_port = parsed.port
    except ValueError as exc:
        raise FetchError("invalid_url", "port tidak valid") from exc
    if explicit_port not in _ALLOWED_PORTS:
        raise FetchError("invalid_url", f"port {explicit_port} tidak diizinkan")

    host = parsed.hostname
    try:
        literal = ipaddress.ip_address(host)
    except ValueError:
        literal = None

    if literal is not None:
        _check_ip(literal)
        return

    port = explicit_port or (443 if parsed.scheme == "https" else 80)
    for address in _resolve_host(host, port):
        _check_ip(ipaddress.ip_address(address))


_LOGIN_RE = re.compile(
    r"\b(?:sign\s+in|log\s+in|login|masuk|captcha|password)\b", re.IGNORECASE
)


def _looks_like_login(text: str) -> bool:
    head = text.strip()[:300]
    return bool(_LOGIN_RE.search(head))


def _extract(html: str) -> str:
    extracted = trafilatura.extract(
        html,
        include_comments=False,
        include_tables=True,
        favor_precision=True,
    )
    if not extracted:
        raise FetchError("empty", "tidak ada teks utama")

    text = extracted.strip()
    if len(text) < MIN_CHARS:
        raise FetchError("too_short", f"{len(text)} karakter")
    if _looks_like_login(text):
        raise FetchError("login_page", "halaman login")
    return text


def fetch_url(
    url: str,
    *,
    transport: httpx.BaseTransport | None = None,
    max_redirects: int = MAX_REDIRECTS,
    timeout: float = TIMEOUT_SECONDS,
    max_bytes: int = MAX_BYTES,
) -> str:
    """Return the main article text, following at most `max_redirects`.

    DNS is resolved before every hop and non-public addresses are rejected
    (SSRF). Note: this validates the resolution, it does not pin the socket to
    the checked IP; the deployment must keep DNS controlled.
    """
    current = url

    with httpx.Client(
        transport=transport,
        follow_redirects=False,
        timeout=timeout,
        headers={"User-Agent": USER_AGENT},
    ) as client:
        for _hop in range(max_redirects + 1):
            _validate_url(current)
            try:
                with client.stream("GET", current) as response:
                    if response.is_redirect:
                        location = response.headers.get("location")
                        if not location:
                            raise FetchError("invalid_url", "redirect tanpa Location")
                        current = urljoin(current, location)
                        continue

                    response.raise_for_status()

                    chunks: list[bytes] = []
                    total = 0
                    for chunk in response.iter_bytes():
                        total += len(chunk)
                        if total > max_bytes:
                            raise FetchError("too_large", f">{max_bytes} bytes")
                        chunks.append(chunk)

                    encoding = response.charset_encoding or "utf-8"
                    html = b"".join(chunks).decode(encoding, errors="replace")
            except httpx.TimeoutException:
                raise FetchError("timeout", "waktu habis") from None
            except httpx.HTTPStatusError as exc:
                raise FetchError(
                    "http_error", f"status {exc.response.status_code}"
                ) from None
            except httpx.HTTPError as exc:
                raise FetchError("network_error", str(exc)) from None

            return _extract(html)

    raise FetchError("too_many_redirects", f">{max_redirects} redirect")