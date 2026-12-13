"""Unified hybrid search orchestrator coordinating web and personal search concurrently."""

import asyncio
import logging
import sqlite3
import time

from app.core.exceptions import AppError, ExternalSearchError
from app.schemas.search import (
    PersonalSearchResultSchema,
    SearchSourceErrorSchema,
    SearchType,
    UnifiedSearchResponse,
    WebSearchResultSchema,
)
from app.schemas.weather import (
    WeatherErrorSchema,
    WeatherPromptSchema,
    WeatherResponseSchema,
)
from app.services.personal_search_service import PersonalSearchService
from app.services.weather_intent import WeatherIntent, detect_weather_intent
from app.services.weather_service import WeatherService
from app.services.web_search_service import PRIVACY_NOTICE, WebSearchService

logger = logging.getLogger(__name__)


async def _empty_weather() -> None:
    return None


class UnifiedSearchService:
    """Executes web, personal, weather, or hybrid search with partial-failure resilience."""

    def __init__(
        self,
        web_search_service: WebSearchService,
        personal_search_service: PersonalSearchService,
        safe_search: str = "moderate",
        weather_service: WeatherService | None = None,
    ) -> None:
        self._web_service = web_search_service
        self._personal_service = personal_search_service
        self._safe_search = safe_search
        self._weather_service = weather_service

    async def search(
        self,
        query: str,
        search_type: SearchType = "all",
        page: int = 1,
        limit: int = 20,
        file_type: str | None = None,
    ) -> UnifiedSearchResponse:
        """Run web, personal, weather, or combined searches and combine categorized results."""
        started = time.perf_counter()

        if search_type == "personal":
            personal_resp = await asyncio.to_thread(
                self._personal_service.search_personal,
                query=query,
                page=page,
                limit=limit,
                file_type=file_type,
            )
            return UnifiedSearchResponse(
                query=query,
                search_type="personal",
                page=page,
                limit=limit,
                web_results=[],
                personal_results=personal_resp.results,
                total_web_results=0,
                total_personal_results=personal_resp.total_results,
                total_results=personal_resp.total_results,
                duration_ms=personal_resp.duration_ms,
                source_errors=[],
                privacy_notice=None,
            )

        weather_intent: WeatherIntent = (
            detect_weather_intent(query)
            if self._weather_service is not None
            else WeatherIntent(is_weather=False)
        )
        weather_prompt: WeatherPromptSchema | None = None
        should_fetch_weather = False

        if weather_intent.is_weather and self._weather_service is not None:
            if weather_intent.location:
                should_fetch_weather = True
            else:
                weather_prompt = WeatherPromptSchema(
                    detected=True,
                    timeframe=weather_intent.timeframe,
                    focus_metric=weather_intent.focus_metric,
                    needs_location=True,
                )

        weather_task = (
            self._weather_service.get_weather(
                location=weather_intent.location,
                source="query",
                timeframe=weather_intent.timeframe,
                focus_metric=weather_intent.focus_metric,
                location_explicit=True,
            )
            if should_fetch_weather and self._weather_service is not None
            else _empty_weather()
        )

        if search_type == "web":
            web_outcome, weather_outcome = await asyncio.gather(
                self._web_service.search_web(
                    query=query,
                    page=page,
                    limit=limit,
                    safe_search=self._safe_search,
                ),
                weather_task,
                return_exceptions=True,
            )
            weather_data, weather_err = _resolve_weather_outcome(
                weather_outcome, weather_intent.location
            )
            if isinstance(web_outcome, BaseException):
                # If weather succeeded or prompted, return 200 with web error alongside weather card.
                if weather_data is not None or weather_prompt is not None:
                    duration_ms = max(1, round((time.perf_counter() - started) * 1000))
                    return UnifiedSearchResponse(
                        query=query,
                        search_type="web",
                        page=page,
                        limit=limit,
                        web_results=[],
                        personal_results=[],
                        total_web_results=0,
                        total_personal_results=0,
                        total_results=1 if weather_data is not None else 0,
                        duration_ms=duration_ms,
                        source_errors=[_to_source_error("web", web_outcome)],
                        privacy_notice=PRIVACY_NOTICE,
                        weather=weather_data,
                        weather_prompt=weather_prompt,
                        weather_error=weather_err,
                    )
                raise web_outcome

            return UnifiedSearchResponse(
                query=query,
                search_type="web",
                page=page,
                limit=limit,
                web_results=web_outcome.results,
                personal_results=[],
                total_web_results=web_outcome.total_results,
                total_personal_results=0,
                total_results=web_outcome.total_results,
                duration_ms=max(web_outcome.duration_ms, round((time.perf_counter() - started) * 1000)),
                source_errors=[],
                privacy_notice=web_outcome.privacy_notice,
                weather=weather_data,
                weather_prompt=weather_prompt,
                weather_error=weather_err,
            )

        # Hybrid mode ("all"): execute web, personal, and optional weather searches concurrently.
        web_task = self._web_service.search_web(
            query=query,
            page=page,
            limit=limit,
            safe_search=self._safe_search,
        )
        personal_task = asyncio.to_thread(
            self._personal_service.search_personal,
            query=query,
            page=page,
            limit=limit,
            file_type=file_type,
        )
        web_outcome, personal_outcome, weather_outcome = await asyncio.gather(
            web_task,
            personal_task,
            weather_task,
            return_exceptions=True,
        )

        weather_data, weather_err = _resolve_weather_outcome(
            weather_outcome, weather_intent.location
        )

        web_results: list[WebSearchResultSchema] = []
        personal_results: list[PersonalSearchResultSchema] = []
        total_web = 0
        total_personal = 0
        source_errors: list[SearchSourceErrorSchema] = []
        privacy_notice: str | None = PRIVACY_NOTICE

        if isinstance(web_outcome, BaseException):
            source_errors.append(_to_source_error("web", web_outcome))
            logger.warning("Hybrid search web source failed: %s", web_outcome)
        else:
            web_results = web_outcome.results
            total_web = web_outcome.total_results
            privacy_notice = web_outcome.privacy_notice

        if isinstance(personal_outcome, BaseException):
            source_errors.append(_to_source_error("personal", personal_outcome))
            logger.warning("Hybrid search personal source failed: %s", personal_outcome)
        else:
            personal_results = personal_outcome.results
            total_personal = personal_outcome.total_results

        # Only fail the request if BOTH web & personal failed AND no weather result/prompt exists.
        if len(source_errors) == 2 and weather_data is None and weather_prompt is None:
            combined = "; ".join(f"{err.source}: {err.message}" for err in source_errors)
            raise ExternalSearchError(
                f"Both web and personal search failed ({combined}).",
                status_code=502,
                code="all_sources_failed",
            )

        duration_ms = max(1, round((time.perf_counter() - started) * 1000))
        return UnifiedSearchResponse(
            query=query,
            search_type="all",
            page=page,
            limit=limit,
            web_results=web_results,
            personal_results=personal_results,
            total_web_results=total_web,
            total_personal_results=total_personal,
            total_results=total_web + total_personal,
            duration_ms=duration_ms,
            source_errors=source_errors,
            privacy_notice=privacy_notice,
            weather=weather_data,
            weather_prompt=weather_prompt,
            weather_error=weather_err,
        )


def _resolve_weather_outcome(
    outcome: WeatherResponseSchema | None | BaseException,
    attempted_location: str | None,
) -> tuple[WeatherResponseSchema | None, WeatherErrorSchema | None]:
    if outcome is None:
        return None, None
    if isinstance(outcome, BaseException):
        if isinstance(outcome, AppError):
            return None, WeatherErrorSchema(
                code=outcome.code,
                message=outcome.message,
                attempted_location=attempted_location,
            )
        return None, WeatherErrorSchema(
            code="weather_unavailable",
            message=str(outcome) or "Unable to fetch weather forecast.",
            attempted_location=attempted_location,
        )
    return outcome, None


def _to_source_error(
    source: str, exc: BaseException
) -> SearchSourceErrorSchema:
    if isinstance(exc, AppError):
        return SearchSourceErrorSchema(
            source=source,  # type: ignore[arg-type]
            code=exc.code,
            message=exc.message,
        )
    if isinstance(exc, sqlite3.Error):
        return SearchSourceErrorSchema(
            source=source,  # type: ignore[arg-type]
            code="personal_database_error",
            message="Local document index could not be queried.",
        )
    return SearchSourceErrorSchema(
        source=source,  # type: ignore[arg-type]
        code="source_error",
        message=str(exc) or f"{source} search failed.",
    )
