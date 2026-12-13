"""Schemas for system health-check responses."""

from typing import Literal

from pydantic import BaseModel


class DatabaseHealth(BaseModel):
    """Connectivity and capability status for the local SQLite database."""

    connected: bool
    engine: Literal["sqlite"] = "sqlite"
    sqlite_version: str | None = None
    fts5_available: bool = False
    error: str | None = None


class HealthResponse(BaseModel):
    """Top-level health-check payload returned by /api/v1/health."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    timestamp: str
    database: DatabaseHealth
