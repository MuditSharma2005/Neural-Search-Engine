"""Database domain model for local search history entries."""

from dataclasses import dataclass


@dataclass(frozen=True)
class SearchHistoryRecord:
    """Represents a row in the search_history table."""

    id: str
    query: str
    search_type: str
    searched_at: str
