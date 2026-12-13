"""Tests for Phase 3 SQLite schema, FTS5 indexing, repositories, and API endpoints."""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.database.connection import get_db_connection
from app.database.migrations import run_migrations
from app.models.document import DocumentRecord
from app.repositories.document_repository import DocumentRepository


def test_migrations_create_tables_and_are_idempotent(
    client: TestClient, test_settings: Settings
) -> None:
    """Verify schema tables exist and re-running migrations applies zero duplicates."""
    _ = client.get("/api/health")
    with get_db_connection(test_settings.resolved_database_path) as connection:
        tables = {
            row["name"]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type IN ('table', 'view');"
            ).fetchall()
        }
        assert {
            "documents",
            "search_history",
            "application_settings",
            "documents_fts",
            "schema_migrations",
        }.issubset(tables)

        second_run = run_migrations(connection, test_settings)
        assert second_run == []


def test_documents_fts5_indexing_and_endpoints(
    client: TestClient, test_settings: Settings
) -> None:
    """Verify FTS5 full-text indexing, listing, safe query handling, and deletion."""
    repo = DocumentRepository(test_settings.resolved_database_path)
    doc = DocumentRecord(
        id="doc-101",
        file_name="privacy-architecture.md",
        file_path="D:\\Notes\\privacy-architecture.md",
        file_type="md",
        file_size=2048,
        indexed_at="2026-12-05T10:00:00+00:00",
        modified_at="2026-12-05T09:00:00+00:00",
        content_hash="abc123def456",
    )
    repo.upsert_with_content(
        doc,
        "Neural Search stores personal document text locally inside SQLite FTS5.",
    )

    # FTS5 query matches indexed content and avoids syntax injection crashes.
    matches, total_matches = repo.search_fts("SQLite FTS5")
    assert total_matches == 1
    assert len(matches) == 1
    matched_doc, snippet, _score = matches[0]
    assert matched_doc.id == "doc-101"
    assert "SQLite" in snippet

    assert repo.search_fts("' OR 1=1 -- AND * \"") == ([], 0)

    # List via REST API
    list_res = client.get("/api/documents")
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] == 1
    assert body["total_size_bytes"] == 2048
    assert body["documents"][0]["file_name"] == "privacy-architecture.md"

    # Delete via REST API removes metadata and FTS5 entry
    del_res = client.delete("/api/documents/doc-101")
    assert del_res.status_code == 200
    assert del_res.json() == {"deleted": True, "id": "doc-101"}
    assert repo.search_fts("SQLite") == ([], 0)

    # Deleting again returns 404
    missing_res = client.delete("/api/documents/doc-101")
    assert missing_res.status_code == 404
    assert missing_res.json()["code"] == "not_found"


def test_history_crud_and_toggle_persistence(client: TestClient) -> None:
    """Verify GET/POST/DELETE /api/history and history_enabled toggle behavior."""
    initial = client.get("/api/history")
    assert initial.status_code == 200
    assert initial.json() == {"items": [], "total": 0}

    created = client.post("/api/history", json={"query": "sqlite fts5", "search_type": "personal"})
    assert created.status_code == 201
    created_item = created.json()
    assert created_item["query"] == "sqlite fts5"
    assert created_item["search_type"] == "personal"

    listed = client.get("/api/history")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    # Disable history via settings and confirm new queries are not persisted
    disable_res = client.put("/api/settings", json={"history_enabled": False})
    assert disable_res.status_code == 200
    assert disable_res.json()["history_enabled"] is False

    skipped = client.post("/api/history", json={"query": "secret query", "search_type": "web"})
    assert skipped.status_code == 204

    listed_after = client.get("/api/history")
    assert listed_after.json()["total"] == 1

    # Clear all history
    cleared = client.delete("/api/history")
    assert cleared.status_code == 200
    assert cleared.json() == {"cleared": 1}
    assert client.get("/api/history").json() == {"items": [], "total": 0}


def test_settings_get_put_and_validation(client: TestClient) -> None:
    """Verify GET/PUT /api/settings persistence and Pydantic input validation."""
    res = client.get("/api/settings")
    assert res.status_code == 200
    defaults = res.json()
    assert defaults["history_enabled"] is True
    assert defaults["safe_search"] == "moderate"
    assert defaults["theme"] == "system"

    # Supports camelCase aliases from frontend as well as snake_case
    updated = client.put(
        "/api/settings",
        json={
            "searxngUrl": "http://localhost:8888/",
            "safeSearch": "strict",
            "requestTimeoutMs": 7500,
            "theme": "dark",
        },
    )
    assert updated.status_code == 200
    data = updated.json()
    assert data["searxng_url"] == "http://localhost:8888"
    assert data["safe_search"] == "strict"
    assert data["request_timeout_ms"] == 7500
    assert data["theme"] == "dark"

    # Rejects unsafe or invalid URLs
    bad_url = client.put("/api/settings", json={"searxng_url": "ftp://invalid.example"})
    assert bad_url.status_code == 422

    # Rejects out-of-range timeout
    bad_timeout = client.put("/api/settings", json={"request_timeout_ms": 50})
    assert bad_timeout.status_code == 422
