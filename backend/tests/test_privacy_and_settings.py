"""Tests verifying every privacy setting, query log redaction, and data deletion."""

import logging
from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.main import create_app


def test_search_queries_redacted_in_logs_by_default(tmp_path: Path, caplog) -> None:
    """Verify ?q=... is redacted in logs when log_search_queries is False."""
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "log_redact.db"),
        searxng_url="http://searxng.local:8080",
        log_search_queries=False,
    )
    app = create_app(settings)

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"query": "topsecret", "results": []})

    app.state.searxng_transport = httpx.MockTransport(handler)

    with caplog.at_level(logging.INFO):
        with TestClient(app) as client:
            res = client.get("/api/search", params={"q": "super-secret-query", "type": "all"})
            assert res.status_code == 200

            access_logger = logging.getLogger("uvicorn.access")
            access_logger.info("GET /api/search?q=super-secret-query&type=all 200")

    joined_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert "super-secret-query" not in joined_logs
    assert "[REDACTED]" in joined_logs


def test_personal_document_content_never_sent_to_searxng(tmp_path: Path) -> None:
    """Verify SearXNG receives only the search query, never local document content or paths."""
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        return httpx.Response(200, json={"query": "hybrid", "results": []})

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "isolation.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    secret_phrase = "CONFIDENTIAL_PASSPHRASE_9911_LOCAL_ONLY"
    with TestClient(app) as client:
        idx_res = client.post(
            "/api/documents/index",
            files=[
                (
                    "files",
                    (
                        "private-vault-doc.txt",
                        f"Hybrid notes containing {secret_phrase}".encode("utf-8"),
                        "text/plain",
                    ),
                )
            ],
        )
        assert idx_res.status_code == 200

        search_res = client.get("/api/search", params={"q": "hybrid", "type": "all"})
        assert search_res.status_code == 200
        assert search_res.json()["total_personal_results"] == 1

    assert len(captured_requests) == 1
    outbound = captured_requests[0]
    assert outbound.method == "GET"
    assert secret_phrase not in str(outbound.url)
    assert "private-vault-doc.txt" not in str(outbound.url)
    assert outbound.content == b""


def test_every_privacy_setting_and_deletion_control(tmp_path: Path) -> None:
    """Verify history toggle, single/all history deletion, single/all index deletion, and SearXNG config."""
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        return httpx.Response(200, json={"query": "check", "results": []})

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "privacy.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://initial-searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    with TestClient(app) as client:
        # 1. History enabled by default: record two entries, delete one, then clear all
        h1 = client.post("/api/history", json={"query": "first query", "search_type": "all"})
        h2 = client.post("/api/history", json={"query": "second query", "search_type": "web"})
        assert h1.status_code == 201
        assert h2.status_code == 201
        assert client.get("/api/history").json()["total"] == 2

        del_one = client.delete(f"/api/history/{h1.json()['id']}")
        assert del_one.status_code == 204
        remaining = client.get("/api/history").json()["items"]
        assert len(remaining) == 1
        assert remaining[0]["query"] == "second query"

        assert client.delete(f"/api/history/{h1.json()['id']}").status_code == 404

        # Disable history and verify new queries are ignored
        assert client.put("/api/settings", json={"history_enabled": False}).status_code == 200
        assert (
            client.post("/api/history", json={"query": "should not save", "search_type": "all"}).status_code
            == 204
        )
        assert client.get("/api/history").json()["total"] == 1

        # Clear all history
        clear_hist = client.delete("/api/history")
        assert clear_hist.status_code == 200
        assert clear_hist.json()["cleared"] == 1
        assert client.get("/api/history").json()["total"] == 0

        # 2. Index 2 docs, remove 1 individually, then clear entire personal index
        up = client.post(
            "/api/documents/index",
            files=[
                ("files", ("alpha.txt", b"Alpha privacy document.", "text/plain")),
                ("files", ("beta.txt", b"Beta privacy document.", "text/plain")),
            ],
        )
        assert up.status_code == 200
        docs = client.get("/api/documents").json()["documents"]
        assert len(docs) == 2

        alpha_id = next(d["id"] for d in docs if d["file_name"] == "alpha.txt")
        assert client.delete(f"/api/documents/{alpha_id}").status_code == 200
        assert client.get("/api/search/personal", params={"q": "Alpha"}).json()["total_results"] == 0
        assert client.get("/api/search/personal", params={"q": "Beta"}).json()["total_results"] == 1

        cleared_idx = client.delete("/api/documents/index")
        assert cleared_idx.status_code == 200
        assert cleared_idx.json()["cleared_documents"] == 1
        assert client.get("/api/documents").json()["total"] == 0
        assert client.get("/api/search/personal", params={"q": "Beta"}).json()["total_results"] == 0

        # 3. Configure SearXNG URL, safe_search, and timeout; verify WebSearch uses updated settings
        upd = client.put(
            "/api/settings",
            json={
                "searxng_url": "https://custom-searx.example.org",
                "safe_search": "strict",
                "request_timeout_ms": 8000,
                "theme": "dark",
            },
        )
        assert upd.status_code == 200
        assert client.get("/api/search/web", params={"q": "check"}).status_code == 200

    assert len(captured_requests) == 1
    assert captured_requests[0].url.host == "custom-searx.example.org"
    assert captured_requests[0].url.params["safesearch"] == "2"
