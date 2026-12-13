"""Health-check service verifying runtime configuration and SQLite connectivity."""

from datetime import datetime, timezone
import logging
import sqlite3

from app.core.config import Settings
from app.database.connection import check_fts5_support, get_db_connection
from app.schemas.health import DatabaseHealth, HealthResponse

logger = logging.getLogger(__name__)


def check_system_health(settings: Settings) -> HealthResponse:
    """Run live database and FTS5 checks and return structured system health."""
    db_health = _check_database_health(settings.resolved_database_path)
    overall_status = "ok" if db_health.connected and db_health.fts5_available else "degraded"

    return HealthResponse(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc).isoformat(),
        database=db_health,
    )


def _check_database_health(database_path: str) -> DatabaseHealth:
    """Verify SQLite read connectivity, version, and FTS5 availability."""
    try:
        with get_db_connection(database_path) as connection:
            version_row = connection.execute("SELECT sqlite_version() AS version;").fetchone()
            sqlite_version = str(version_row["version"]) if version_row else None
            fts5_available = check_fts5_support(connection)
            return DatabaseHealth(
                connected=True,
                sqlite_version=sqlite_version,
                fts5_available=fts5_available,
            )
    except (sqlite3.Error, OSError) as exc:
        logger.exception("SQLite health check failed")
        return DatabaseHealth(
            connected=False,
            sqlite_version=None,
            fts5_available=False,
            error=str(exc),
        )
