"""Parameterized SQLite repository for application_settings."""

import uuid

from app.database.connection import get_db_connection


class SettingsRepository:
    """Manages key/value settings in the application_settings table."""

    def __init__(self, database_path: str) -> None:
        self._database_path = database_path

    def get_all(self) -> dict[str, str]:
        """Return all stored application settings as a key/value dict."""
        with get_db_connection(self._database_path) as connection:
            rows = connection.execute(
                "SELECT setting_key, setting_value FROM application_settings;"
            ).fetchall()
        return {str(row["setting_key"]): str(row["setting_value"]) for row in rows}

    def get_by_key(self, key: str) -> str | None:
        """Fetch a single setting value by key."""
        with get_db_connection(self._database_path) as connection:
            row = connection.execute(
                "SELECT setting_value FROM application_settings WHERE setting_key = ?;",
                (key,),
            ).fetchone()
        return str(row["setting_value"]) if row else None

    def upsert_many(self, values: dict[str, str]) -> dict[str, str]:
        """Atomically insert or update multiple settings."""
        with get_db_connection(self._database_path) as connection:
            for key, value in values.items():
                connection.execute(
                    """
                    INSERT INTO application_settings (id, setting_key, setting_value)
                    VALUES (?, ?, ?)
                    ON CONFLICT(setting_key) DO UPDATE SET
                        setting_value = excluded.setting_value;
                    """,
                    (str(uuid.uuid4()), key, value),
                )
            connection.commit()
        return self.get_all()
