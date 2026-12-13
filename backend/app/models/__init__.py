"""Domain data models for SQLite persistence."""

from app.models.base import AppMetadataRecord
from app.models.document import DocumentRecord
from app.models.history import SearchHistoryRecord
from app.models.setting import ApplicationSettingRecord

__all__ = [
    "AppMetadataRecord",
    "ApplicationSettingRecord",
    "DocumentRecord",
    "SearchHistoryRecord",
]
