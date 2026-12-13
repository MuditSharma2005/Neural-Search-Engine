"""Baseline data structures for backend domain models."""

from dataclasses import dataclass


@dataclass(frozen=True)
class AppMetadataRecord:
    """Represents a key/value entry stored in the local app_metadata table."""

    key: str
    value: str
    updated_at: str
