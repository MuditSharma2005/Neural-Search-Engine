"""SQLite connection management with WAL mode and FTS5 verification."""

from contextlib import contextmanager
import sqlite3
from typing import Iterator

from app.utils.paths import ensure_parent_directory


def create_sqlite_connection(database_path: str) -> sqlite3.Connection:
    """Open a configured SQLite connection with row mapping and safety pragmas."""
    ensure_parent_directory(database_path)
    connection = sqlite3.connect(database_path, timeout=5.0)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON;")
    connection.execute("PRAGMA busy_timeout = 5000;")

    if database_path != ":memory:":
        connection.execute("PRAGMA journal_mode = WAL;")
        connection.execute("PRAGMA synchronous = NORMAL;")

    return connection


@contextmanager
def get_db_connection(database_path: str) -> Iterator[sqlite3.Connection]:
    """Context manager that yields a SQLite connection and closes it cleanly."""
    connection = create_sqlite_connection(database_path)
    try:
        yield connection
    finally:
        connection.close()


def check_fts5_support(connection: sqlite3.Connection) -> bool:
    """Verify whether the SQLite build supports FTS5 full-text search."""
    try:
        connection.execute("CREATE VIRTUAL TABLE temp._fts5_health_probe USING fts5(content);")
        connection.execute("DROP TABLE temp._fts5_health_probe;")
        return True
    except sqlite3.Error:
        return False
