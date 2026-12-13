"""API routes for persisted application settings."""

from fastapi import APIRouter, Depends

from app.api.dependencies import get_settings_service
from app.schemas.settings import AppSettingsResponse, AppSettingsUpdateRequest
from app.services.settings_service import SettingsService

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get(
    "",
    response_model=AppSettingsResponse,
    summary="Get persisted application settings",
)
def get_application_settings(
    service: SettingsService = Depends(get_settings_service),
) -> AppSettingsResponse:
    """Return current application and privacy settings stored in SQLite."""
    return service.get_settings()


@router.put(
    "",
    response_model=AppSettingsResponse,
    summary="Update persisted application settings",
)
def update_application_settings(
    payload: AppSettingsUpdateRequest,
    service: SettingsService = Depends(get_settings_service),
) -> AppSettingsResponse:
    """Validate and persist updated application settings in SQLite."""
    return service.update_settings(payload)
