"""Tests for health-check endpoint, SQLite connectivity, FTS5 support, and CORS."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.database.connection import get_db_connection
from app.main import create_app


def test_api_health_endpoint_ok(client: TestClient, test_settings: Settings) -> None:
    """Verify /api/v1/health reports healthy SQLite connectivity and FTS5 support."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == test_settings.app_name
    assert payload["version"] == test_settings.app_version
    assert payload["environment"] == "test"
    assert payload["timestamp"]

    db_info = payload["database"]
    assert db_info["connected"] is True
    assert db_info["engine"] == "sqlite"
    assert db_info["sqlite_version"]
    assert db_info["fts5_available"] is True
    assert db_info["error"] is None


def test_root_and_api_health_endpoints_ok(client: TestClient) -> None:
    """Verify /health and /api/health liveness probes respond with 200 OK."""
    for path in ("/health", "/api/health"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["status"] == "ok"


def test_database_initializes_metadata_table(client: TestClient, test_settings: Settings) -> None:
    """Verify lifespan startup creates app_metadata and records schema_phase."""
    _ = client.get("/api/health")
    with get_db_connection(test_settings.resolved_database_path) as connection:
        row = connection.execute(
            "SELECT value FROM app_metadata WHERE key = 'schema_phase';"
        ).fetchone()
    assert row is not None
    assert row["value"] == "5"


def test_cors_allows_configured_local_origin(client: TestClient) -> None:
    """Verify configured local frontend origin receives CORS allow header."""
    response = client.get(
        "/api/v1/health",
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_blocks_untrusted_origin(client: TestClient) -> None:
    """Verify untrusted origins do not receive CORS allow header."""
    response = client.get(
        "/api/v1/health",
        headers={"Origin": "https://untrusted.example.com"},
    )
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_settings_ignores_wildcard_cors_origin() -> None:
    """Verify wildcard '*' is stripped from parsed CORS origins."""
    settings = Settings(cors_origins="*, http://localhost:5173, ")
    assert settings.cors_origins_list == ["http://localhost:5173"]


def test_health_returns_503_when_database_unavailable(tmp_path: Path) -> None:
    """Verify /api/v1/health returns 503 degraded if database path is invalid."""
    # Point database_path to an existing directory so SQLite open fails.
    bad_db_dir = tmp_path / "not_a_file"
    bad_db_dir.mkdir()
    valid_db_file = tmp_path / "initial.db"

    settings = Settings(
        environment="test",
        database_path=str(valid_db_file),
    )
    application = create_app(settings)

    with TestClient(application) as test_client:
        # Simulate database becoming inaccessible after startup.
        application.state.settings = Settings(
            environment="test",
            database_path=str(bad_db_dir),
        )
        response = test_client.get("/api/v1/health")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["database"]["connected"] is False
    assert payload["database"]["error"]
