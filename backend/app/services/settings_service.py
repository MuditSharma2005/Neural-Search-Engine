"""Service layer for reading and updating persisted application settings."""

import logging

from app.core.config import Settings
from app.repositories.settings_repository import SettingsRepository
from app.schemas.settings import (
    AppSettingsResponse,
    AppSettingsUpdateRequest,
    SafeSearchLevel,
    ThemePreference,
)

logger = logging.getLogger(__name__)


class SettingsService:
    """Validates, resolves defaults, and persists application settings in SQLite."""

    def __init__(self, repository: SettingsRepository, app_settings: Settings) -> None:
        self._repository = repository
        self._app_settings = app_settings

    def get_settings(self) -> AppSettingsResponse:
        raw = self._repository.get_all()
        return self._to_response(raw)

    def update_settings(self, payload: AppSettingsUpdateRequest) -> AppSettingsResponse:
        updates: dict[str, str] = {}
        if payload.history_enabled is not None:
            updates["history_enabled"] = "true" if payload.history_enabled else "false"
        if payload.searxng_url is not None:
            updates["searxng_url"] = payload.searxng_url
        if payload.safe_search is not None:
            updates["safe_search"] = payload.safe_search
        if payload.request_timeout_ms is not None:
            updates["request_timeout_ms"] = str(payload.request_timeout_ms)
        if payload.theme is not None:
            updates["theme"] = payload.theme
        if payload.autocomplete_enabled is not None:
            updates["autocomplete_enabled"] = "true" if payload.autocomplete_enabled else "false"
        if payload.web_autocomplete_enabled is not None:
            updates["web_autocomplete_enabled"] = (
                "true" if payload.web_autocomplete_enabled else "false"
            )
        if payload.personal_autocomplete_enabled is not None:
            updates["personal_autocomplete_enabled"] = (
                "true" if payload.personal_autocomplete_enabled else "false"
            )
        if payload.autocomplete_backend is not None:
            updates["autocomplete_backend"] = payload.autocomplete_backend

        raw = self._repository.upsert_many(updates) if updates else self._repository.get_all()
        logger.info("Updated %d application settings", len(updates))
        return self._to_response(raw)

    def _to_response(self, raw: dict[str, str]) -> AppSettingsResponse:
        history_enabled = raw.get("history_enabled", "true").lower() == "true"
        searxng_url = raw.get("searxng_url", self._app_settings.searxng_url)

        safe_search_raw = raw.get("safe_search", "moderate")
        safe_search: SafeSearchLevel = (
            safe_search_raw if safe_search_raw in {"off", "moderate", "strict"} else "moderate"  # type: ignore[assignment]
        )

        try:
            timeout_ms = int(raw.get("request_timeout_ms", "5000"))
        except ValueError:
            timeout_ms = 5000

        theme_raw = raw.get("theme", "system")
        theme: ThemePreference = (
            theme_raw if theme_raw in {"light", "dark", "system"} else "system"  # type: ignore[assignment]
        )

        autocomplete_enabled = raw.get("autocomplete_enabled", "true").lower() == "true"
        web_autocomplete_enabled = raw.get("web_autocomplete_enabled", "true").lower() == "true"
        personal_autocomplete_enabled = (
            raw.get("personal_autocomplete_enabled", "true").lower() == "true"
        )
        autocomplete_backend = raw.get("autocomplete_backend", "").strip().lower()

        return AppSettingsResponse(
            history_enabled=history_enabled,
            searxng_url=searxng_url,
            safe_search=safe_search,
            request_timeout_ms=timeout_ms,
            theme=theme,
            autocomplete_enabled=autocomplete_enabled,
            web_autocomplete_enabled=web_autocomplete_enabled,
            personal_autocomplete_enabled=personal_autocomplete_enabled,
            autocomplete_backend=autocomplete_backend,
        )
