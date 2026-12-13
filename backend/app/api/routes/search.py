"""API routes for unified hybrid search, public web search, and personal document search."""

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import (
    get_autocomplete_service,
    get_personal_search_service,
    get_unified_search_service,
    get_web_search_service,
)
from app.core.exceptions import ValidationAppError
from app.schemas.search import (
    AutocompleteResponse,
    PersonalSearchResponse,
    SearchType,
    UnifiedSearchResponse,
    WebSearchResponse,
)
from app.services.autocomplete_service import AutocompleteService
from app.services.personal_search_service import PersonalSearchService
from app.services.unified_search_service import UnifiedSearchService
from app.services.web_search_service import WebSearchService

router = APIRouter(prefix="/search", tags=["search"])


@router.get(
    "",
    response_model=UnifiedSearchResponse,
    summary="Execute unified hybrid search across web and personal documents",
)
async def unified_search(
    q: str = Query(..., min_length=1, max_length=500, description="Search query string"),
    search_type: SearchType = Query(
        default="all",
        alias="type",
        description="Search scope: all, web, or personal",
    ),
    page: int = Query(default=1, ge=1, le=100, description="Result page number"),
    limit: int = Query(default=20, ge=1, le=50, description="Maximum results per source"),
    file_type: str | None = Query(default=None, description="Optional personal file type filter"),
    service: UnifiedSearchService = Depends(get_unified_search_service),
) -> UnifiedSearchResponse:
    """Run web, personal, or combined search with partial-failure resilience."""
    cleaned_query = q.strip()
    if not cleaned_query:
        raise ValidationAppError("Search query 'q' cannot be blank.")

    return await service.search(
        query=cleaned_query,
        search_type=search_type,
        page=page,
        limit=limit,
        file_type=file_type,
    )


@router.get(
    "/web",
    response_model=WebSearchResponse,
    summary="Search the public web via configured SearXNG instance",
)
async def search_web(
    q: str = Query(..., min_length=1, max_length=500, description="Search query string"),
    page: int = Query(default=1, ge=1, le=20, description="Result page number"),
    limit: int = Query(default=20, ge=1, le=50, description="Maximum results to return"),
    search_ctx: tuple[WebSearchService, str] = Depends(get_web_search_service),
) -> WebSearchResponse:
    """Execute a privacy-respecting web search through the configured SearXNG endpoint."""
    cleaned_query = q.strip()
    if not cleaned_query:
        raise ValidationAppError("Search query 'q' cannot be blank.")

    service, safe_search = search_ctx
    return await service.search_web(
        query=cleaned_query,
        page=page,
        limit=limit,
        safe_search=safe_search,
    )


@router.get(
    "/personal",
    response_model=PersonalSearchResponse,
    summary="Search locally indexed personal documents via SQLite FTS5",
)
def search_personal(
    q: str = Query(..., min_length=1, max_length=500, description="Search query string"),
    page: int = Query(default=1, ge=1, le=100, description="Result page number"),
    limit: int = Query(default=20, ge=1, le=50, description="Results per page"),
    file_type: str | None = Query(default=None, description="Optional file type filter"),
    service: PersonalSearchService = Depends(get_personal_search_service),
) -> PersonalSearchResponse:
    """Search locally indexed personal documents without transmitting content externally."""
    cleaned_query = q.strip()
    if not cleaned_query:
        raise ValidationAppError("Search query 'q' cannot be blank.")

    return service.search_personal(
        query=cleaned_query,
        page=page,
        limit=limit,
        file_type=file_type,
    )


@router.get(
    "/autocomplete",
    response_model=AutocompleteResponse,
    summary="Fetch privacy-respecting search autocomplete suggestions",
)
async def search_autocomplete(
    q: str = Query(..., min_length=2, max_length=200, description="Partial query prefix"),
    search_type: SearchType = Query(
        default="all",
        alias="type",
        description="Search scope: all, web, or personal",
    ),
    limit: int = Query(default=8, ge=1, le=15, description="Maximum suggestions to return"),
    service: AutocompleteService = Depends(get_autocomplete_service),
) -> AutocompleteResponse:
    """Return deduplicated history, local personal file, and optional web autocomplete suggestions."""
    cleaned_query = " ".join(q.split()).strip()
    if len(cleaned_query) < 2:
        raise ValidationAppError("Autocomplete query 'q' must contain at least 2 characters.")

    return await service.suggest(
        query=cleaned_query,
        search_type=search_type,
        limit=limit,
    )
