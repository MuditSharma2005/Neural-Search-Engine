"""Ordered, idempotent SQLite schema migrations including FTS5 virtual tables."""

from datetime import datetime, timezone
import logging
import sqlite3
import uuid

from app.core.config import Settings

logger = logging.getLogger(__name__)


def _migration_001_initial_schema(connection: sqlite3.Connection, _settings: Settings) -> None:
    """Create core tables (documents, search_history, application_settings) and FTS5 index."""
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS app_metadata (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL UNIQUE,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0,
            indexed_at TEXT NOT NULL,
            modified_at TEXT NOT NULL,
            content_hash TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_documents_file_type ON documents(file_type);
        CREATE INDEX IF NOT EXISTS idx_documents_indexed_at ON documents(indexed_at DESC);

        CREATE TABLE IF NOT EXISTS search_history (
            id TEXT PRIMARY KEY,
            query TEXT NOT NULL,
            search_type TEXT NOT NULL CHECK (search_type IN ('all', 'web', 'personal')),
            searched_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_search_history_searched_at ON search_history(searched_at DESC);

        CREATE TABLE IF NOT EXISTS application_settings (
            id TEXT PRIMARY KEY,
            setting_key TEXT NOT NULL UNIQUE,
            setting_value TEXT NOT NULL
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
            document_id UNINDEXED,
            file_name,
            content,
            tokenize = 'unicode61'
        );
        """
    )


def _migration_002_seed_default_settings(
    connection: sqlite3.Connection, settings: Settings
) -> None:
    """Seed baseline application settings if not already present."""
    defaults = {
        "history_enabled": "true",
        "searxng_url": settings.searxng_url,
        "safe_search": "moderate",
        "request_timeout_ms": "5000",
        "theme": "system",
    }
    for key, value in defaults.items():
        connection.execute(
            """
            INSERT OR IGNORE INTO application_settings (id, setting_key, setting_value)
            VALUES (?, ?, ?);
            """,
            (str(uuid.uuid4()), key, value),
        )


def _migration_003_document_status_columns(
    connection: sqlite3.Connection, _settings: Settings
) -> None:
    """Add indexing_status, error_message, and content_hash index on documents."""
    existing_cols = {
        str(row["name"])
        for row in connection.execute("PRAGMA table_info(documents);").fetchall()
    }
    if "indexing_status" not in existing_cols:
        connection.execute(
            "ALTER TABLE documents ADD COLUMN indexing_status TEXT NOT NULL DEFAULT 'indexed';"
        )
    if "error_message" not in existing_cols:
        connection.execute(
            "ALTER TABLE documents ADD COLUMN error_message TEXT;"
        )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_documents_content_hash ON documents(content_hash);"
    )


MIGRATIONS = (
    ("001_initial_schema", "Create documents, search_history, application_settings, and documents_fts", _migration_001_initial_schema),
    ("002_seed_default_settings", "Seed default application settings", _migration_002_seed_default_settings),
    ("003_document_status_columns", "Add indexing_status, error_message, and content_hash index", _migration_003_document_status_columns),
)


def run_migrations(connection: sqlite3.Connection, settings: Settings) -> list[str]:
    """Apply pending SQLite migrations in order and return newly applied version IDs."""
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY,
            description TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );
        """
    )

    applied_rows = connection.execute("SELECT version FROM schema_migrations;").fetchall()
    applied_versions = {str(row["version"]) for row in applied_rows}
    newly_applied: list[str] = []

    for version, description, migration_fn in MIGRATIONS:
        if version in applied_versions:
            continue
        migration_fn(connection, settings)
        now_iso = datetime.now(timezone.utc).isoformat()
        connection.execute(
            """
            INSERT INTO schema_migrations (version, description, applied_at)
            VALUES (?, ?, ?);
            """,
            (version, description, now_iso),
        )
        newly_applied.append(version)
        logger.info("Applied database migration %s: %s", version, description)

    return newly_applied
