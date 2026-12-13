"""FastAPI dependency providers wiring repositories and services."""

from fastapi import Depends, Request

from app.adapters.open_meteo_adapter import OpenMeteoAdapter
from app.adapters.searxng_adapter import SearxngAdapter
from app.core.config import Settings, get_settings
from app.repositories.document_repository import DocumentRepository
from app.repositories.history_repository import HistoryRepository
from app.repositories.settings_repository import SettingsRepository
from app.services.autocomplete_service import AutocompleteConfig, AutocompleteService
from app.services.document_service import DocumentService
from app.services.history_service import HistoryService
from app.services.indexing_service import DocumentIndexingService
from app.services.personal_search_service import PersonalSearchService
from app.services.settings_service import SettingsService
from app.services.unified_search_service import UnifiedSearchService
from app.services.weather_service import WeatherService, WeatherTtlCache
from app.services.web_search_service import WebSearchService


def get_runtime_settings(request: Request) -> Settings:
    """Resolve Settings from app.state when available, falling back to environment settings."""
    return getattr(request.app.state, "settings", None) or get_settings()


def get_document_service(settings: Settings = Depends(get_runtime_settings)) -> DocumentService:
    """Provide DocumentService backed by the configured SQLite database."""
    repo = DocumentRepository(settings.resolved_database_path)
    return DocumentService(repo, settings)


def get_indexing_service(
    settings: Settings = Depends(get_runtime_settings),
) -> DocumentIndexingService:
    """Provide DocumentIndexingService backed by SQLite FTS5 and security config."""
    repo = DocumentRepository(settings.resolved_database_path)
    return DocumentIndexingService(repo, settings)


def get_personal_search_service(
    settings: Settings = Depends(get_runtime_settings),
) -> PersonalSearchService:
    """Provide PersonalSearchService querying local SQLite FTS5."""
    repo = DocumentRepository(settings.resolved_database_path)
    return PersonalSearchService(repo)


def get_history_service(settings: Settings = Depends(get_runtime_settings)) -> HistoryService:
    """Provide HistoryService backed by SQLite history and settings repositories."""
    db_path = settings.resolved_database_path
    return HistoryService(
        history_repository=HistoryRepository(db_path),
        settings_repository=SettingsRepository(db_path),
    )


def get_settings_service(settings: Settings = Depends(get_runtime_settings)) -> SettingsService:
    """Provide SettingsService backed by the application_settings table."""
    repo = SettingsRepository(settings.resolved_database_path)
    return SettingsService(repo, settings)


def get_web_search_service(
    request: Request,
    settings: Settings = Depends(get_runtime_settings),
    settings_service: SettingsService = Depends(get_settings_service),
) -> tuple[WebSearchService, str]:
    """Provide WebSearchService configured from env/persisted settings and safe_search mode."""
    effective = settings_service.get_settings()
    base_url = effective.searxng_url or settings.searxng_url
    timeout_seconds = effective.request_timeout_ms / 1000.0
    transport = getattr(request.app.state, "searxng_transport", None)
    adapter = SearxngAdapter(
        base_url=base_url,
        timeout_seconds=timeout_seconds,
        transport=transport,
    )
    return WebSearchService(adapter), effective.safe_search


def get_weather_service(
    request: Request,
    settings_service: SettingsService = Depends(get_settings_service),
) -> WeatherService:
    """Provide WeatherService backed by Open-Meteo and per-app TTL cache."""
    effective = settings_service.get_settings()
    timeout_seconds = effective.request_timeout_ms / 1000.0
    transport = getattr(request.app.state, "weather_transport", None)
    cache = getattr(request.app.state, "weather_cache", None)
    if cache is None:
        cache = WeatherTtlCache(ttl_seconds=600.0, max_entries=128)
        request.app.state.weather_cache = cache

    adapter = OpenMeteoAdapter(
        timeout_seconds=timeout_seconds,
        transport=transport,
    )
    return WeatherService(adapter=adapter, cache=cache)


def get_unified_search_service(
    web_ctx: tuple[WebSearchService, str] = Depends(get_web_search_service),
    personal_service: PersonalSearchService = Depends(get_personal_search_service),
    weather_service: WeatherService = Depends(get_weather_service),
) -> UnifiedSearchService:
    """Provide UnifiedSearchService combining web, personal, and weather search services."""
    web_service, safe_search = web_ctx
    return UnifiedSearchService(
        web_search_service=web_service,
        personal_search_service=personal_service,
        safe_search=safe_search,
        weather_service=weather_service,
    )


def get_autocomplete_service(
    request: Request,
    settings: Settings = Depends(get_runtime_settings),
    settings_service: SettingsService = Depends(get_settings_service),
) -> AutocompleteService:
    """Provide AutocompleteService combining local SQLite sources and optional SearXNG completions."""
    effective = settings_service.get_settings()
    base_url = effective.searxng_url or settings.searxng_url
    timeout_seconds = effective.request_timeout_ms / 1000.0
    transport = getattr(request.app.state, "searxng_transport", None)
    adapter = SearxngAdapter(
        base_url=base_url,
        timeout_seconds=timeout_seconds,
        transport=transport,
    )
    db_path = settings.resolved_database_path
    return AutocompleteService(
        history_repository=HistoryRepository(db_path),
        document_repository=DocumentRepository(db_path),
        searxng_adapter=adapter,
        config=AutocompleteConfig(
            autocomplete_enabled=effective.autocomplete_enabled,
            history_enabled=effective.history_enabled,
            web_autocomplete_enabled=effective.web_autocomplete_enabled,
            personal_autocomplete_enabled=effective.personal_autocomplete_enabled,
            autocomplete_backend=effective.autocomplete_backend,
        ),
    )
