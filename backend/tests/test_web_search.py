"""Tests for Phase 4 SearXNG web search adapter, URL validation, and GET /api/search/web."""

from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.main import create_app
from app.utils.urls import extract_domain, validate_http_url


def test_url_validator_blocks_unsafe_schemes() -> None:
    """Verify only well-formed http/https URLs pass validation."""
    assert validate_http_url("https://example.com/docs?q=1") == "https://example.com/docs?q=1"
    assert extract_domain("https://Sub.Example.com/path") == "sub.example.com"

    assert validate_http_url("javascript:alert(1)") is None
    assert validate_http_url("data:text/html,<script>alert(1)</script>") is None
    assert validate_http_url("file:///C:/Windows/System32") is None
    assert validate_http_url("/relative/path") is None
    assert validate_http_url("   ") is None


def test_web_search_parses_and_normalizes_searxng_results(tmp_path: Path) -> None:
    """Verify GET /api/search/web queries SearXNG, filters bad URLs, and normalizes fields."""
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        return httpx.Response(
            200,
            json={
                "query": "sqlite fts5",
                "number_of_results": 3,
                "results": [
                    {
                        "title": "<b>SQLite</b> FTS5 Extension",
                        "url": "https://sqlite.org/fts5.html",
                        "content": "Full-text search &amp; BM25 ranking in <em>SQLite</em>.",
                        "engine": "duckduckgo",
                    },
                    {
                        "title": "Unsafe Script Link",
                        "url": "javascript:alert('xss')",
                        "content": "Should be filtered out.",
                        "engine": "evil",
                    },
                    {
                        "title": "Duplicate URL",
                        "url": "https://sqlite.org/fts5.html",
                        "content": "Duplicate should be deduplicated.",
                        "engine": "bing",
                    },
                    {
                        "title": "",
                        "url": "http://docs.python.org/3/library/sqlite3.html",
                        "description": "Python sqlite3 module documentation.",
                        "engines": ["qwant"],
                    },
                ],
            },
        )

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "web_search.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    with TestClient(app) as client:
        res = client.get("/api/search/web", params={"q": "sqlite fts5", "page": 2})

    assert res.status_code == 200
    assert len(captured_requests) == 1
    req = captured_requests[0]
    assert req.url.host == "searxng.local"
    assert req.url.port == 8080
    assert req.url.path == "/search"
    assert req.url.params["q"] == "sqlite fts5"
    assert req.url.params["format"] == "json"
    assert req.url.params["pageno"] == "2"
    assert req.url.params["safesearch"] == "1"

    data = res.json()
    assert data["query"] == "sqlite fts5"
    assert data["page"] == 2
    assert data["provider"] == "searxng"
    assert data["total_results"] == 2
    assert "upstream" in data["privacy_notice"].lower()

    first, second = data["results"]
    assert first["title"] == "SQLite FTS5 Extension"
    assert first["url"] == "https://sqlite.org/fts5.html"
    assert first["description"] == "Full-text search & BM25 ranking in SQLite."
    assert first["domain"] == "sqlite.org"
    assert first["engine"] == "duckduckgo"
    assert first["source"] == "web"

    assert second["title"] == "docs.python.org"
    assert second["domain"] == "docs.python.org"
    assert second["engine"] == "qwant"


def test_web_search_empty_results_and_blank_query(tmp_path: Path) -> None:
    """Verify empty result sets return 200 with 0 results and blank queries fail validation."""

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"query": "obscurequeryxyz", "results": []})

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "empty_search.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    with TestClient(app) as client:
        ok_res = client.get("/api/search/web", params={"q": "obscurequeryxyz"})
        assert ok_res.status_code == 200
        assert ok_res.json()["results"] == []
        assert ok_res.json()["total_results"] == 0

        blank_res = client.get("/api/search/web", params={"q": "   "})
        assert blank_res.status_code == 400


def test_web_search_handles_timeouts_and_connection_failures(tmp_path: Path) -> None:
    """Verify timeouts return 504, connection errors return 502, and 403 JSON error is surfaced."""
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "error_search.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)

    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Timed out", request=request)

    def connect_error_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    def forbidden_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, text="Forbidden")

    with TestClient(app) as client:
        app.state.searxng_transport = httpx.MockTransport(timeout_handler)
        timeout_res = client.get("/api/search/web", params={"q": "test"})
        assert timeout_res.status_code == 504
        assert timeout_res.json()["code"] == "web_search_timeout"

        app.state.searxng_transport = httpx.MockTransport(connect_error_handler)
        conn_res = client.get("/api/search/web", params={"q": "test"})
        assert conn_res.status_code == 502
        assert conn_res.json()["code"] == "web_search_connection_error"

        app.state.searxng_transport = httpx.MockTransport(forbidden_handler)
        forbidden_res = client.get("/api/search/web", params={"q": "test"})
        assert forbidden_res.status_code == 502
        assert forbidden_res.json()["code"] == "searxng_json_disabled"
