"""Health-check API routes."""

from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse

from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.health_service import check_system_health

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Check backend and SQLite health",
)
def get_health(request: Request) -> JSONResponse:
    """Return service readiness and live SQLite/FTS5 connectivity status."""
    settings: Settings = getattr(request.app.state, "settings", None) or get_settings()
    health_payload = check_system_health(settings)
    http_status = (
        status.HTTP_200_OK
        if health_payload.status == "ok"
        else status.HTTP_503_SERVICE_UNAVAILABLE
    )
    return JSONResponse(status_code=http_status, content=health_payload.model_dump())
