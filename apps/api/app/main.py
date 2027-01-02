"""FastAPI application factory: routers, rate limiting, service wiring (docs/02 §4)."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from internsync_ai.eligibility.copy import copy_dir
from internsync_ai.taxonomy import schema_dir
from internsync_ai.tier3_llm.prompt import prompts_dir
from slowapi.errors import RateLimitExceeded

from app.admin_service import AdminService
from app.assistant_service import AssistantService
from app.config import get_settings
from app.confirm_service import ConfirmService
from app.db import SupabaseAdmin
from app.eligibility_service import EligibilityService
from app.email_service import EmailSender, FakeSender, ResendSender
from app.errors import register_exception_handlers
from app.export_service import ExportService
from app.extraction_service import ExtractionService
from app.guest_ticket import GuestTickets
from app.idempotency import IdempotencyStore
from app.logging import configure_logging
from app.middleware import (
    BodySizeLimitMiddleware,
    RequestIdMiddleware,
    SecurityHeadersMiddleware,
)
from app.opportunities_service import OpportunitiesService
from app.plan_service import PlanService
from app.practice_service import PracticeService
from app.providers import (
    build_assistant_router,
    build_llm_client,
    build_ner_model,
    build_usage_service,
)
from app.ratelimit import limiter, rate_limit_handler
from app.reminder_service import ReminderService
from app.routers import api_router, internal_router


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    admin: SupabaseAdmin | None = None
    if settings.supabase_url and settings.supabase_service_role_key:
        admin = SupabaseAdmin(settings)

    usage = build_usage_service(settings)
    client = build_llm_client(settings)
    ner = build_ner_model(settings)
    assistant_router = build_assistant_router(settings)

    tickets: GuestTickets | None = None
    if settings.guest_ticket_secret:
        tickets = GuestTickets(secret=settings.guest_ticket_secret)
        app.state.guest_tickets = tickets
    app.state.ner_model = ner
    app.state.assistant_router = assistant_router
    app.state.extraction_service = ExtractionService(
        settings=settings, admin=admin, client=client, usage=usage, ner=ner
    )
    app.state.confirm_service = ConfirmService(admin=admin, tickets=tickets)
    app.state.eligibility_service = EligibilityService(admin=admin)
    app.state.plan_service = PlanService(admin=admin)
    app.state.export_service = ExportService(admin=admin)
    app.state.practice_service = PracticeService(
        settings=settings, admin=admin, client=client, usage=usage
    )
    app.state.assistant_service = AssistantService(
        settings=settings,
        client=client,
        usage=usage,
        router_model=assistant_router,
    )
    opportunities_service = OpportunitiesService(settings=settings, admin=admin)
    app.state.opportunities_service = opportunities_service
    app.state.admin_service = AdminService(
        settings=settings,
        admin=admin,
        ner_model=ner,
        assistant_router=assistant_router,
        llm_client=client,
        extraction_service=app.state.extraction_service,
    )
    app.state.admin = admin
    app.state.idempotency_store = IdempotencyStore()
    sender: EmailSender | None = None
    if settings.email_provider == "fake":
        sender = FakeSender()
    elif settings.email_api_key and settings.email_from:
        sender = ResendSender(api_key=settings.email_api_key, from_email=settings.email_from)
    app.state.email_sender = sender
    unsubscribe_secret = settings.email_unsubscribe_secret.strip()
    if not unsubscribe_secret and settings.email_provider == "fake":
        unsubscribe_secret = settings.cron_shared_secret.strip()
    app.state.reminder_service = (
        ReminderService(
            admin=admin,
            sender=sender,
            unsubscribe_secret=unsubscribe_secret,
            web_url=settings.web_app_url,
            api_public_url=settings.api_public_url,
        )
        if sender is not None and admin is not None and unsubscribe_secret
        else None
    )
    try:
        yield
    finally:
        await _aclose(opportunities_service)
        await _aclose(client)
        await _aclose(usage)
        await _aclose(admin)


async def _aclose(resource: object | None) -> None:
    close = getattr(resource, "close", None) or getattr(resource, "aclose", None)
    if close is None:
        return
    result = close()
    if hasattr(result, "__await__"):
        await result


def create_app() -> FastAPI:
    configure_logging()
    settings = get_settings()
    app = FastAPI(
        title="INTERNSYNC API",
        version="0.1.0",
        openapi_url="/openapi.json" if settings.enable_openapi_docs else None,
        docs_url="/docs" if settings.enable_openapi_docs else None,
        redoc_url="/redoc" if settings.enable_openapi_docs else None,
        lifespan=_lifespan,
    )
    app.state.settings = settings

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Confirm-Delete",
            "X-Request-Id",
        ],
        expose_headers=[
            "X-Request-Id",
            "X-Guest-Remaining",
            "X-Extraction-Degraded",
            "Content-Disposition",
        ],
    )
    app.add_middleware(BodySizeLimitMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)
    # Added last so it runs outermost and always stamps the response.
    app.add_middleware(RequestIdMiddleware)

    register_exception_handlers(app)
    app.include_router(api_router)
    app.include_router(internal_router)

    @app.get("/healthz", tags=["ops"])
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", tags=["ops"])
    async def readyz(request: Request) -> JSONResponse:
        active_settings = getattr(request.app.state, "settings", settings)
        checks = {
            "service": getattr(request.app.state, "extraction_service", None) is not None,
            "database": getattr(request.app.state, "admin", None) is not None,
            "auth": bool(
                active_settings.supabase_jwks_url or active_settings.supabase_jwt_secret
            ),
            "assets": (
                (schema_dir() / "skills_taxonomy.yaml").is_file()
                and (prompts_dir() / "extract_lowongan.md").is_file()
                and (copy_dir() / "eligibility.json").is_file()
            ),
        }
        all_ok = all(checks.values())
        return JSONResponse(
            status_code=200 if all_ok else 503,
            content={"status": "ok" if all_ok else "degraded", "checks": checks},
        )

    return app


app = create_app()