"""Parameterized SQLite repository for local search history."""

from datetime import datetime, timezone
import sqlite3
import uuid

from app.database.connection import get_db_connection
from app.models.history import SearchHistoryRecord


def _row_to_history(row: sqlite3.Row) -> SearchHistoryRecord:
    return SearchHistoryRecord(
        id=str(row["id"]),
        query=str(row["query"]),
        search_type=str(row["search_type"]),
        searched_at=str(row["searched_at"]),
    )


class HistoryRepository:
    """Manages CRUD operations on the search_history table."""

    def __init__(self, database_path: str) -> None:
        self._database_path = database_path

    def list_recent(self, limit: int = 50) -> list[SearchHistoryRecord]:
        """Return recent searches ordered newest first."""
        with get_db_connection(self._database_path) as connection:
            rows = connection.execute(
                """
                SELECT id, query, search_type, searched_at
                FROM search_history
                ORDER BY searched_at DESC
                LIMIT ?;
                """,
                (limit,),
            ).fetchall()
        return [_row_to_history(row) for row in rows]

    def search_matching(self, query: str, limit: int = 5) -> list[SearchHistoryRecord]:
        """Return recent history records matching query substring, prioritizing prefix matches."""
        cleaned = query.strip().lower()
        if not cleaned:
            return []

        prefix_pattern = f"{cleaned}%"
        contains_pattern = f"%{cleaned}%"
        with get_db_connection(self._database_path) as connection:
            rows = connection.execute(
                """
                SELECT id, query, search_type, searched_at
                FROM search_history
                WHERE LOWER(query) LIKE ?
                ORDER BY
                    CASE WHEN LOWER(query) LIKE ? THEN 0 ELSE 1 END ASC,
                    searched_at DESC
                LIMIT ?;
                """,
                (contains_pattern, prefix_pattern, limit),
            ).fetchall()
        return [_row_to_history(row) for row in rows]

    def add(self, query: str, search_type: str) -> SearchHistoryRecord:
        """Insert a search history record (deduplicating identical query+type)."""
        now_iso = datetime.now(timezone.utc).isoformat()
        record_id = str(uuid.uuid4())

        with get_db_connection(self._database_path) as connection:
            connection.execute(
                """
                DELETE FROM search_history
                WHERE LOWER(query) = LOWER(?) AND search_type = ?;
                """,
                (query, search_type),
            )
            connection.execute(
                """
                INSERT INTO search_history (id, query, search_type, searched_at)
                VALUES (?, ?, ?, ?);
                """,
                (record_id, query, search_type, now_iso),
            )
            connection.commit()

        return SearchHistoryRecord(
            id=record_id,
            query=query,
            search_type=search_type,
            searched_at=now_iso,
        )

    def delete_by_id(self, history_id: str) -> bool:
        """Delete a single search history entry by ID."""
        with get_db_connection(self._database_path) as connection:
            cursor = connection.execute(
                "DELETE FROM search_history WHERE id = ?;",
                (history_id,),
            )
            connection.commit()
            return cursor.rowcount > 0

    def clear_all(self) -> int:
        """Delete all entries from search_history and return count deleted."""
        with get_db_connection(self._database_path) as connection:
            cursor = connection.execute("DELETE FROM search_history;")
            connection.commit()
            return cursor.rowcount
