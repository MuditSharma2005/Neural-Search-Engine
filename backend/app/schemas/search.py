"""Pydantic schemas for normalized web, personal, and unified hybrid search responses."""

from typing import Literal

from pydantic import BaseModel

from app.schemas.weather import (
    WeatherErrorSchema,
    WeatherPromptSchema,
    WeatherResponseSchema,
)

SearchType = Literal["all", "web", "personal"]


class WebSearchResultSchema(BaseModel):
    """Normalized public web search result with validated HTTP(S) URL."""

    id: str
    title: str
    url: str
    description: str
    domain: str
    engine: str | None = None
    source: Literal["web"] = "web"


class WebSearchResponse(BaseModel):
    """Response payload for GET /api/search/web."""

    query: str
    page: int
    provider: Literal["searxng"] = "searxng"
    results: list[WebSearchResultSchema]
    total_results: int
    duration_ms: int
    privacy_notice: str


class PersonalSearchResultSchema(BaseModel):
    """Normalized personal document match returned from SQLite FTS5."""

    id: str
    document_id: str
    file_name: str
    file_path: str
    file_type: str
    file_size: int
    snippet: str
    score: float
    modified_at: str
    indexed_at: str
    source: Literal["personal"] = "personal"


class PersonalSearchResponse(BaseModel):
    """Paginated response payload for GET /api/search/personal."""

    query: str
    page: int
    limit: int
    results: list[PersonalSearchResultSchema]
    total_results: int
    total_pages: int
    duration_ms: int


class SearchSourceErrorSchema(BaseModel):
    """Error metadata when one search source fails during a hybrid query."""

    source: Literal["web", "personal"]
    code: str
    message: str


class UnifiedSearchResponse(BaseModel):
    """Response payload for GET /api/search?q={query}&type={all|web|personal}."""

    query: str
    search_type: SearchType
    page: int
    limit: int
    web_results: list[WebSearchResultSchema]
    personal_results: list[PersonalSearchResultSchema]
    total_web_results: int
    total_personal_results: int
    total_results: int
    duration_ms: int
    source_errors: list[SearchSourceErrorSchema]
    privacy_notice: str | None = None
    weather: WeatherResponseSchema | None = None
    weather_prompt: WeatherPromptSchema | None = None
    weather_error: WeatherErrorSchema | None = None


AutocompleteCategory = Literal["history", "web", "personal"]


class AutocompleteSuggestionSchema(BaseModel):
    """Single ranked autocomplete suggestion returned to the search bar."""

    id: str
    text: str
    category: AutocompleteCategory
    sub_label: str | None = None
    history_id: str | None = None
    document_id: str | None = None
    file_name: str | None = None
    file_path: str | None = None
    file_type: str | None = None
    score: float = 0.0


class AutocompleteResponse(BaseModel):
    """Response payload for GET /api/search/autocomplete."""

    query: str
    search_type: SearchType
    suggestions: list[AutocompleteSuggestionSchema]
    total_suggestions: int
    web_source_status: Literal["ok", "unavailable", "disabled"]
    duration_ms: int
