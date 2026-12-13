"""Backend tests for modular, privacy-first Google-style search autocomplete."""

import logging
from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.main import create_app


def test_autocomplete_requires_two_chars_and_combines_ranked_deduped_sources(
    tmp_path: Path,
) -> None:
    """Verify min length >= 2, SearXNG OpenSearch parsing, personal FTS5, history, and dedup."""
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        return httpx.Response(
            200,
            json=[
                "artif",
                [
                    "artificial intelligence",
                    "artificial intelligence applications",
                    "artificial intelligence in healthcare",
                ],
                [],
                [],
            ],
        )

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "autocomplete.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    with TestClient(app) as client:
        # 1. Single-character query rejected (min_length=2)
        too_short = client.get("/api/search/autocomplete", params={"q": "a"})
        assert too_short.status_code == 422

        # 2. Seed local history & indexed personal document
        hist_res = client.post(
            "/api/history",
            json={"query": "artificial intelligence", "search_type": "all"},
        )
        assert hist_res.status_code == 201

        doc_res = client.post(
            "/api/documents/index",
            files=[
                (
                    "files",
                    (
                        "artificial-intelligence-guide.md",
                        b"# Overview\nArtificial Intelligence applications in healthcare diagnostics.",
                        "text/markdown",
                    ),
                )
            ],
        )
        assert doc_res.status_code == 200

        # 3. Execute autocomplete query
        auto_res = client.get("/api/search/autocomplete", params={"q": "artif", "type": "all"})
        assert auto_res.status_code == 200
        payload = auto_res.json()

        assert payload["query"] == "artif"
        assert payload["web_source_status"] == "ok"
        assert payload["total_suggestions"] >= 3

        categories = {item["category"] for item in payload["suggestions"]}
        assert "history" in categories
        assert "personal" in categories
        assert "web" in categories

        # Deduplicated case-insensitively: "artificial intelligence" appears once (from history)
        lowered_texts = [item["text"].lower() for item in payload["suggestions"]]
        assert lowered_texts.count("artificial intelligence") == 1
        assert any(
            item["category"] == "history" and item["history_id"] is not None
            for item in payload["suggestions"]
        )
        assert len(captured_requests) == 1
        assert captured_requests[0].url.path == "/autocompleter"


def test_autocomplete_keeps_personal_data_local_and_respects_privacy_settings(
    tmp_path: Path,
) -> None:
    """Verify personal docs never leak to SearXNG and modular source toggles are honored."""
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        return httpx.Response(200, json=["neural", ["neural network", "neural search"], [], []])

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "autocomplete_privacy.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(handler)

    secret_token = "SECRET_DOC_TOKEN_987"
    with TestClient(app) as client:
        client.post(
            "/api/documents/index",
            files=[
                (
                    "files",
                    (
                        "neural-architecture-secret.txt",
                        f"Neural architecture notes with {secret_token}".encode("utf-8"),
                        "text/plain",
                    ),
                )
            ],
        )
        client.post("/api/history", json={"query": "neural search", "search_type": "all"})

        # Personal-only mode must NEVER contact SearXNG /autocompleter
        personal_only = client.get(
            "/api/search/autocomplete",
            params={"q": "neural", "type": "personal"},
        )
        assert personal_only.status_code == 200
        assert personal_only.json()["web_source_status"] == "disabled"
        assert len(captured_requests) == 0
        assert any(
            item["category"] == "personal" for item in personal_only.json()["suggestions"]
        )

        # All mode calls SearXNG with only the query prefix, never document text/paths
        all_res = client.get("/api/search/autocomplete", params={"q": "neural", "type": "all"})
        assert all_res.status_code == 200
        assert len(captured_requests) == 1
        assert secret_token not in str(captured_requests[0].url)
        assert "neural-architecture-secret.txt" not in str(captured_requests[0].url)

        # Disable web_autocomplete_enabled via Settings -> no external call in all/web mode
        put_res = client.put(
            "/api/settings",
            json={"web_autocomplete_enabled": False, "history_enabled": False},
        )
        assert put_res.status_code == 200
        assert put_res.json()["web_autocomplete_enabled"] is False

        offline_res = client.get("/api/search/autocomplete", params={"q": "neural", "type": "all"})
        assert offline_res.status_code == 200
        data = offline_res.json()
        assert data["web_source_status"] == "disabled"
        assert len(captured_requests) == 1
        assert all(item["category"] == "personal" for item in data["suggestions"])

        # Disable autocomplete master toggle -> empty suggestions, no external call
        client.put("/api/settings", json={"autocomplete_enabled": False})
        disabled_res = client.get("/api/search/autocomplete", params={"q": "neural", "type": "all"})
        assert disabled_res.status_code == 200
        assert disabled_res.json()["suggestions"] == []
        assert len(captured_requests) == 1


def test_autocomplete_graceful_fallback_and_log_redaction(tmp_path: Path, caplog) -> None:
    """Verify external SearXNG failure preserves local suggestions and logs redact ?q=."""

    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Autocomplete timed out", request=request)

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "autocomplete_fallback.db"),
        document_vault_dir=str(tmp_path / "vault"),
        searxng_url="http://searxng.local:8080",
        log_search_queries=False,
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(failing_handler)

    with caplog.at_level(logging.INFO):
        with TestClient(app) as client:
            client.post("/api/history", json={"query": "confidential-roadmap", "search_type": "all"})
            res = client.get(
                "/api/search/autocomplete",
                params={"q": "confid", "type": "all"},
            )
            assert res.status_code == 200
            body = res.json()
            assert body["web_source_status"] == "unavailable"
            assert any(
                item["category"] == "history" and item["text"] == "confidential-roadmap"
                for item in body["suggestions"]
            )

            logging.getLogger("uvicorn.access").info(
                "GET /api/search/autocomplete?q=super-private-prefix&type=all 200"
            )

    logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "super-private-prefix" not in logs
    assert "[REDACTED]" in logs
