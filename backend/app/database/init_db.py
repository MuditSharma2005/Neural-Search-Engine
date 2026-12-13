"""SQLite database initialization and migration runner."""

from datetime import datetime, timezone
import logging

from app.core.config import Settings, get_settings
from app.database.connection import get_db_connection
from app.database.migrations import run_migrations

logger = logging.getLogger(__name__)


def initialize_database(database_path: str, settings: Settings | None = None) -> None:
    """Initialize SQLite schema via ordered migrations and update metadata."""
    resolved_settings = settings or get_settings()
    with get_db_connection(database_path) as connection:
        run_migrations(connection, resolved_settings)

        now_iso = datetime.now(timezone.utc).isoformat()
        connection.execute(
            """
            INSERT INTO app_metadata (key, value, updated_at)
            VALUES ('schema_phase', '5', ?)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = excluded.updated_at;
            """,
            (now_iso,),
        )
        connection.commit()
    logger.info("SQLite database initialized at %s", database_path)
