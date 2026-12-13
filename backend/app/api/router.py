"""Top-level API router aggregating all backend route modules."""

from fastapi import APIRouter

from app.api.routes.documents import router as documents_router
from app.api.routes.health import router as health_router
from app.api.routes.history import router as history_router
from app.api.routes.search import router as search_router
from app.api.routes.settings import router as settings_router
from app.api.routes.weather import router as weather_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(documents_router)
api_router.include_router(history_router)
api_router.include_router(search_router)
api_router.include_router(settings_router)
api_router.include_router(weather_router)
