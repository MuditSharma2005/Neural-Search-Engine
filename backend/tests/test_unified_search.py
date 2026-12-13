"""Tests for Phase 6 unified hybrid search endpoint and partial-failure handling."""

from pathlib import Path
import sqlite3

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.main import create_app


def _seed_personal_doc(client: TestClient, filename: str, content: str) -> None:
    res = client.post(
        "/api/documents/index",
        files=[("files", (filename, content.encode("utf-8"), "text/plain"))],
    )
    assert res.status_code == 200
    assert res.json()["indexed"] == 1


def _searxng_ok_handler(_request: httpx.Request) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "query": "hybrid",
            "results": [
                {
                    "title": "Hybrid Search Guide",
                    "url": "https://example.org/hybrid-search",
                    "content": "Combining local and web search cleanly.",
                    "engine": "duckduckgo",
                }
            ],
        },
    )


def test_unified_search_all_web_and_personal_modes(tmp_path: Path) -> None:
    """Verify GET /api/search supports type=all, type=web, and type=personal."""
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "unified.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(_searxng_ok_handler)

    with TestClient(app) as client:
        _seed_personal_doc(client, "hybrid-notes.txt", "Hybrid search notes stored locally.")

        # 1. type=all returns categorized web + personal results
        all_res = client.get("/api/search", params={"q": "hybrid", "type": "all"})
        assert all_res.status_code == 200
        all_data = all_res.json()
        assert all_data["query"] == "hybrid"
        assert all_data["search_type"] == "all"
        assert all_data["total_web_results"] == 1
        assert all_data["total_personal_results"] == 1
        assert all_data["total_results"] == 2
        assert all_data["source_errors"] == []
        assert all_data["duration_ms"] >= 1
        assert all_data["web_results"][0]["title"] == "Hybrid Search Guide"
        assert all_data["personal_results"][0]["file_name"] == "hybrid-notes.txt"

        # 2. type=web returns web results only
        web_res = client.get("/api/search", params={"q": "hybrid", "type": "web"})
        assert web_res.status_code == 200
        web_data = web_res.json()
        assert web_data["search_type"] == "web"
        assert web_data["total_web_results"] == 1
        assert web_data["total_personal_results"] == 0
        assert web_data["personal_results"] == []

        # 3. type=personal returns personal results only without privacy notice
        personal_res = client.get("/api/search", params={"q": "hybrid", "type": "personal"})
        assert personal_res.status_code == 200
        p_data = personal_res.json()
        assert p_data["search_type"] == "personal"
        assert p_data["total_personal_results"] == 1
        assert p_data["total_web_results"] == 0
        assert p_data["web_results"] == []
        assert p_data["privacy_notice"] is None


def test_unified_search_partial_failure_web_down_returns_personal(tmp_path: Path) -> None:
    """When SearXNG fails in type=all, personal results still return with web source_error."""

    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "partial_web.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(failing_handler)

    with TestClient(app) as client:
        _seed_personal_doc(client, "local-doc.txt", "Local resilient search content.")

        res = client.get("/api/search", params={"q": "resilient", "type": "all"})
        assert res.status_code == 200
        data = res.json()
        assert data["total_personal_results"] == 1
        assert data["total_web_results"] == 0
        assert len(data["source_errors"]) == 1
        assert data["source_errors"][0]["source"] == "web"
        assert data["source_errors"][0]["code"] == "web_search_connection_error"


def test_unified_search_partial_failure_personal_error_returns_web(
    tmp_path: Path, monkeypatch
) -> None:
    """When personal DB fails in type=all, web results still return with personal source_error."""
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "partial_personal.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(_searxng_ok_handler)

    def broken_search_fts(*_args, **_kwargs):
        raise sqlite3.OperationalError("Simulated FTS5 failure")

    with TestClient(app) as client:
        monkeypatch.setattr(
            "app.repositories.document_repository.DocumentRepository.search_fts",
            broken_search_fts,
        )
        res = client.get("/api/search", params={"q": "hybrid", "type": "all"})
        assert res.status_code == 200
        data = res.json()
        assert data["total_web_results"] == 1
        assert data["total_personal_results"] == 0
        assert len(data["source_errors"]) == 1
        assert data["source_errors"][0]["source"] == "personal"
        assert data["source_errors"][0]["code"] == "personal_database_error"


def test_unified_search_both_fail_and_validation(tmp_path: Path, monkeypatch) -> None:
    """When both sources fail in type=all, return 502; invalid type or blank query fails validation."""

    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "both_fail.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(failing_handler)

    def broken_search_fts(*_args, **_kwargs):
        raise sqlite3.OperationalError("Simulated FTS5 failure")

    with TestClient(app) as client:
        assert client.get("/api/search", params={"q": "   ", "type": "all"}).status_code == 400
        assert client.get("/api/search", params={"q": "hi", "type": "invalid"}).status_code == 422

        monkeypatch.setattr(
            "app.repositories.document_repository.DocumentRepository.search_fts",
            broken_search_fts,
        )
        both_res = client.get("/api/search", params={"q": "hybrid", "type": "all"})
        assert both_res.status_code == 502
        assert both_res.json()["code"] == "all_sources_failed"
