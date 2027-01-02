"""Extraction endpoints: POST /v1/extractions, GET /v1/extractions/{id} (docs/05 §2)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any, cast

from fastapi import APIRouter, Header, Request, Response

from app.confirm_service import ConfirmService
from app.deps import CurrentUser, OptionalPrincipal, client_ip
from app.errors import ProblemError
from app.extraction_service import (
    ExtractionService,
    resolve_source_text,
    validate_image_payload,
)
from app.guest_ticket import GuestTickets
from app.idempotency import IdempotencyStore, request_fingerprint
from app.ratelimit import CONFIRM_LIMIT, EXTRACTION_READ_LIMIT, USER_EXTRACTION_LIMIT, limiter
from app.schemas.extraction import (
    ConfirmRequest,
    ConfirmResponse,
    ExtractionAccepted,
    ExtractionDetail,
    ExtractionRef,
    ExtractionRequest,
    ExtractionStored,
    GuestConfirmRequest,
    ManualConfirmRequest,
)

router = APIRouter(tags=["extractions"])


def _service(request: Request) -> ExtractionService:
    """The service is created in the lifespan; tests may inject a stand-in."""
    service = getattr(request.app.state, "extraction_service", None)
    if service is None or not callable(getattr(service, "create", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
    return cast("ExtractionService", service)


def _tickets(request: Request) -> GuestTickets:
    tickets = getattr(request.app.state, "guest_tickets", None)
    if not isinstance(tickets, GuestTickets):
        raise ProblemError(503, "internal_error", "Service unavailable", "Tiket tamu belum siap.")
    return tickets


def _confirm_service(request: Request) -> ConfirmService:
    service = getattr(request.app.state, "confirm_service", None)
    if service is None or not callable(getattr(service, "confirm_user", None)):
        raise ProblemError(503, "internal_error", "Service unavailable", "Layanan belum siap.")
    return cast("ConfirmService", service)


def _require_user(principal: Any) -> uuid.UUID:
    """Confirming needs a real account: guests sign in first (docs/05 §2)."""
    if principal.is_guest:
        raise ProblemError(
            401, "unauthorized", "Unauthorized", "Masuk dulu untuk menyimpan lowongan."
        )
    if principal.user_id is None:  # pragma: no cover - guarded by the dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")
    return uuid.UUID(str(principal.user_id))


def _idempotency(request: Request) -> IdempotencyStore | None:
    store = getattr(request.app.state, "idempotency_store", None)
    return store if isinstance(store, IdempotencyStore) else None


@router.post(
    "/extractions",
    response_model=ExtractionAccepted | ExtractionRef,
    responses={
        200: {"description": "Ekstraksi selesai (pengguna) atau tiket tamu diterbitkan"},
        401: {"description": "unauthorized"},
        413: {"description": "payload_too_large"},
        422: {"description": "validation_error, not_a_posting, link_unreadable"},
        429: {"description": "rate_limited"},
        502: {"description": "llm_unavailable"},
        503: {"description": "budget_exhausted"},
    },
)
@limiter.limit(USER_EXTRACTION_LIMIT)
async def create_extraction(
    request: Request,
    payload: ExtractionRequest,
    response: Response,
    principal: OptionalPrincipal,
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> ExtractionAccepted | ExtractionRef:
    """Text, public URL, and poster images (≤ 5 MB) are processed synchronously."""
    if principal.is_guest and payload.doc_kind == "panduan":
        raise ProblemError(
            401,
            "unauthorized",
            "Unauthorized",
            "Masuk dulu untuk membaca panduan magang kampus.",
        )

    image_digest: str | None = None
    if payload.source_type == "image":
        _, _, image_digest = validate_image_payload(payload)

    store = _idempotency(request)
    scope = f"ip:{client_ip(request)}" if principal.is_guest else f"user:{principal.user_id}"
    fingerprint = request_fingerprint(payload.model_dump(mode="json"))
    if store is not None:
        cached = store.lookup(
            scope=scope,
            endpoint="POST:/v1/extractions",
            key=idempotency_key,
            fingerprint=fingerprint,
        )
        if cached is not None:
            cached_payload, cached_headers = cached
            for header_name, header_val in cached_headers.items():
                response.headers[header_name] = header_val
            if "ticket" in cached_payload:
                return ExtractionRef.model_validate(cached_payload)
            return ExtractionAccepted.model_validate(cached_payload)

    service = _service(request)

    if principal.is_guest:
        from internsync_ai.preprocess.hash import text_hash

        if payload.source_type == "image":
            digest = image_digest or validate_image_payload(payload)[2]
            text = None
        else:
            text = await resolve_source_text(payload)
            digest = text_hash(text)
        tickets = _tickets(request)
        ip = client_ip(request)
        if not tickets.take_slot(ip):
            raise ProblemError(
                429, "rate_limited", "Too many requests", "Tamu dibatasi 5 ekstraksi per jam."
            )
        outcome = await service.create(
            payload, user_id=None, source_text=text, text_hash=digest
        )
        remaining = tickets.remaining(ip)
        guest_headers: dict[str, str] = {"x-guest-remaining": str(remaining)}
        if outcome.degraded:
            guest_headers["x-extraction-degraded"] = "true"
        for header_name, header_val in guest_headers.items():
            response.headers[header_name] = header_val
        guest_ref = ExtractionRef(
            ticket=tickets.encode(
                outcome.result,
                outcome.pipeline_version,
                text_hash=digest,
                source_type=payload.source_type,
                doc_kind=payload.doc_kind,
                source_ref=payload.url,
            ),
            pipeline_version=outcome.pipeline_version,
            cost_usd=outcome.cost_usd,
            latency_ms=outcome.latency_ms,
            result=outcome.result,
            guest_remaining=remaining,
            extracted_text=outcome.extracted_text,
        )
        if store is not None:
            store.save(
                scope=scope,
                endpoint="POST:/v1/extractions",
                key=idempotency_key,
                fingerprint=fingerprint,
                payload=guest_ref.model_dump(mode="json"),
                headers=guest_headers,
            )
        return guest_ref

    if principal.user_id is None:  # pragma: no cover - guarded by the dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")

    outcome = await service.create(payload, user_id=principal.user_id)
    user_headers: dict[str, str] = {}
    if outcome.degraded:
        user_headers["x-extraction-degraded"] = "true"
        response.headers["x-extraction-degraded"] = "true"
    accepted = ExtractionAccepted(
        id=outcome.id,
        status=outcome.status,  # type: ignore[arg-type]
        pipeline_version=outcome.pipeline_version,
        cost_usd=outcome.cost_usd,
        latency_ms=outcome.latency_ms,
        result=outcome.result,
        extracted_text=outcome.extracted_text,
    )
    if store is not None:
        store.save(
            scope=scope,
            endpoint="POST:/v1/extractions",
            key=idempotency_key,
            fingerprint=fingerprint,
            payload=accepted.model_dump(mode="json"),
            headers=user_headers or None,
        )
    return accepted


@router.get(
    "/extractions/{extraction_id}",
    response_model=ExtractionDetail,
    responses={
        403: {"description": "forbidden (tamu)"},
        404: {"description": "not_found"},
        429: {"description": "rate_limited"},
    },
)
@limiter.limit(EXTRACTION_READ_LIMIT)
async def get_extraction(
    extraction_id: uuid.UUID,
    request: Request,
    principal: CurrentUser,
) -> ExtractionDetail:
    """A user's own extraction; guests carry a ticket instead of an id."""
    if principal.is_guest:
        raise ProblemError(403, "forbidden", "Forbidden", "Tamu tidak punya riwayat.")
    if principal.user_id is None:  # pragma: no cover - guarded by the dependency
        raise ProblemError(401, "unauthorized", "Unauthorized", "Token tanpa subjek.")

    service = _service(request)
    stored = await service.fetch(extraction_id, principal.user_id)
    if stored is None:
        raise ProblemError(404, "not_found", "Not found", "Ekstraksi tidak ditemukan.")
    row = ExtractionStored.model_validate(stored)
    posting_id: uuid.UUID | None = None
    if row.status == "confirmed" and hasattr(service, "fetch_posting_id"):
        posting_id = await service.fetch_posting_id(extraction_id, principal.user_id)
    return ExtractionDetail(
        extraction=row,
        eligibility_allowed=row.status == "confirmed",
        posting_id=posting_id,
    )


_CONFIRM_RESPONSES: dict[int | str, dict[str, str]] = {
    200: {"description": "Posting dibuat dari ekstraksi terkonfirmasi"},
    401: {"description": "unauthorized (tamu harus masuk dulu)"},
    404: {"description": "not_found"},
    409: {"description": "conflict (sudah dikonfirmasi)"},
    422: {"description": "validation_error"},
    429: {"description": "rate_limited"},
}


@router.post(
    "/extractions/confirm",
    response_model=ConfirmResponse,
    responses=_CONFIRM_RESPONSES,
)
@limiter.limit(CONFIRM_LIMIT)
async def confirm_guest_extraction(
    request: Request,
    payload: GuestConfirmRequest,
    principal: CurrentUser,
) -> ConfirmResponse:
    """Tamu menyimpan hasil: verifikasi Bearer JWT Supabase + tiket (docs/05 §2)."""
    user_id = _require_user(principal)
    outcome = await _confirm_service(request).confirm_guest(user_id, payload)
    return ConfirmResponse(
        posting_id=outcome.posting_id,
        shared_to_community=outcome.shared_to_community,
    )


@router.post(
    "/extractions/manual-confirm",
    response_model=ConfirmResponse,
    responses=_CONFIRM_RESPONSES,
)
@limiter.limit(CONFIRM_LIMIT)
async def confirm_manual_extraction(
    request: Request,
    payload: ManualConfirmRequest,
    principal: CurrentUser,
) -> ConfirmResponse:
    """Simpan Lembar Bedah yang diisi manual oleh pengguna masuk (B-02)."""
    user_id = _require_user(principal)
    outcome = await _confirm_service(request).confirm_manual(user_id, payload)
    return ConfirmResponse(
        posting_id=outcome.posting_id,
        shared_to_community=outcome.shared_to_community,
    )


@router.post(
    "/extractions/{extraction_id}/confirm",
    response_model=ConfirmResponse,
    responses=_CONFIRM_RESPONSES,
)
@limiter.limit(CONFIRM_LIMIT)
async def confirm_extraction(
    extraction_id: uuid.UUID,
    request: Request,
    payload: ConfirmRequest,
    principal: CurrentUser,
) -> ConfirmResponse:
    """Terapkan koreksi, catat `extraction_corrections`, buat `postings`."""
    user_id = _require_user(principal)
    outcome = await _confirm_service(request).confirm_user(
        extraction_id, user_id, payload
    )
    return ConfirmResponse(
        posting_id=outcome.posting_id,
        shared_to_community=outcome.shared_to_community,
    )