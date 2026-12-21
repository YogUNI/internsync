"""API routers, mounted under /v1 (docs/05)."""

from fastapi import APIRouter

from app.routers.extractions import router as extractions_router
from app.routers.plan import router as plan_router
from app.routers.postings import router as postings_router

api_router = APIRouter(prefix="/v1")
api_router.include_router(extractions_router)
api_router.include_router(postings_router)
api_router.include_router(plan_router)

__all__ = ["api_router"]