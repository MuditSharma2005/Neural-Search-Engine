"""Shared pytest fixtures for backend foundation tests."""

from pathlib import Path
from typing import Iterator

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    """Create isolated test settings backed by a temporary SQLite database."""
    db_file = tmp_path / "test_private_search.db"
    return Settings(
        app_name="Neural Search API Test",
        app_version="0.1.0-test",
        environment="test",
        database_path=str(db_file),
        cors_origins="http://localhost:5173,http://127.0.0.1:5173",
    )


@pytest.fixture
def client(test_settings: Settings) -> Iterator[TestClient]:
    """Provide a FastAPI TestClient with lifespan initialization executed."""
    application = create_app(test_settings)
    with TestClient(application) as test_client:
        yield test_client
