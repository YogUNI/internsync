"""API routers, mounted under /v1 (docs/05)."""

from fastapi import APIRouter

from app.routers.extractions import router as extractions_router

api_router = APIRouter(prefix="/v1")
api_router.include_router(extractions_router)

__all__ = ["api_router"]