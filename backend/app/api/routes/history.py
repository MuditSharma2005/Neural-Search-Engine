"""API routes for local search history."""

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.dependencies import get_history_service
from app.schemas.history import (
    ClearHistoryResponse,
    SearchHistoryCreateRequest,
    SearchHistoryItemSchema,
    SearchHistoryListResponse,
)
from app.services.history_service import HistoryService

router = APIRouter(prefix="/history", tags=["history"])


@router.get(
    "",
    response_model=SearchHistoryListResponse,
    summary="List recent local searches",
)
def get_history(
    limit: int = Query(default=50, ge=1, le=200),
    service: HistoryService = Depends(get_history_service),
) -> SearchHistoryListResponse:
    """Return locally stored recent search queries ordered newest first."""
    return service.list_history(limit=limit)


@router.post(
    "",
    response_model=SearchHistoryItemSchema | None,
    status_code=status.HTTP_201_CREATED,
    summary="Record a local search query if history is enabled",
)
def record_history_item(
    payload: SearchHistoryCreateRequest,
    response: Response,
    service: HistoryService = Depends(get_history_service),
) -> SearchHistoryItemSchema | None:
    """Persist a search entry locally unless search history is disabled in settings."""
    item = service.record_search(query=payload.query, search_type=payload.search_type)
    if item is None:
        response.status_code = status.HTTP_204_NO_CONTENT
        return None
    return item


@router.delete(
    "",
    response_model=ClearHistoryResponse,
    summary="Clear all local search history",
)
def clear_history(
    service: HistoryService = Depends(get_history_service),
) -> ClearHistoryResponse:
    """Delete all search history entries from the local database."""
    return service.clear_history()


@router.delete(
    "/{history_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a single search history entry",
)
def delete_history_item(
    history_id: str,
    service: HistoryService = Depends(get_history_service),
) -> None:
    """Remove a single search history record by ID."""
    service.delete_history_item(history_id)
