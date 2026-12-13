"""Database domain model for persisted application settings."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ApplicationSettingRecord:
    """Represents a row in the application_settings table."""

    id: str
    setting_key: str
    setting_value: str
