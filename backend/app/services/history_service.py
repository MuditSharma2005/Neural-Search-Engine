"""Service layer for local search history management."""

import logging

from app.core.exceptions import NotFoundError
from app.repositories.history_repository import HistoryRepository
from app.repositories.settings_repository import SettingsRepository
from app.schemas.history import (
    ClearHistoryResponse,
    SearchHistoryItemSchema,
    SearchHistoryListResponse,
)

logger = logging.getLogger(__name__)


class HistoryService:
    """Coordinates reading, recording, and clearing local search history."""

    def __init__(
        self,
        history_repository: HistoryRepository,
        settings_repository: SettingsRepository,
    ) -> None:
        self._history_repository = history_repository
        self._settings_repository = settings_repository

    def list_history(self, limit: int = 50) -> SearchHistoryListResponse:
        records = self._history_repository.list_recent(limit=limit)
        items = [SearchHistoryItemSchema.from_record(record) for record in records]
        return SearchHistoryListResponse(items=items, total=len(items))

    def record_search(self, query: str, search_type: str) -> SearchHistoryItemSchema | None:
        enabled_raw = self._settings_repository.get_by_key("history_enabled")
        if enabled_raw is not None and enabled_raw.lower() == "false":
            return None
        record = self._history_repository.add(query=query, search_type=search_type)
        return SearchHistoryItemSchema.from_record(record)

    def delete_history_item(self, history_id: str) -> None:
        deleted = self._history_repository.delete_by_id(history_id)
        if not deleted:
            raise NotFoundError(f"Search history item '{history_id}' was not found.")

    def clear_history(self) -> ClearHistoryResponse:
        cleared = self._history_repository.clear_all()
        logger.info("Cleared %d search history entries", cleared)
        return ClearHistoryResponse(cleared=cleared)
