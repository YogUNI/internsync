"""API routers, mounted under /v1 (docs/05)."""

from fastapi import APIRouter

from app.routers.admin import router as admin_router
from app.routers.announcements import router as announcements_router
from app.routers.assistant import router as assistant_router
from app.routers.extractions import router as extractions_router
from app.routers.feedback import router as feedback_router
from app.routers.internal import router as internal_router
from app.routers.me import router as me_router
from app.routers.opportunities import router as opportunities_router
from app.routers.plan import router as plan_router
from app.routers.postings import router as postings_router
from app.routers.practice import router as practice_router
from app.routers.presence import router as presence_router
from app.routers.reminders import router as reminders_router

api_router = APIRouter(prefix="/v1")
api_router.include_router(extractions_router)
api_router.include_router(feedback_router)
api_router.include_router(postings_router)
api_router.include_router(plan_router)
api_router.include_router(reminders_router)
api_router.include_router(me_router)
api_router.include_router(opportunities_router)
api_router.include_router(practice_router)
api_router.include_router(presence_router)
api_router.include_router(assistant_router)
api_router.include_router(admin_router)
api_router.include_router(announcements_router)

__all__ = ["api_router", "internal_router"]