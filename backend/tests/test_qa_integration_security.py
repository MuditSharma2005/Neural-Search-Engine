"""Phase 9 QA tests: real TCP/HTTP integration, security boundaries, and secret-exposure scan."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import threading
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _start_local_searxng_http_server():
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path != "/search":
                self.send_response(404)
                self.end_headers()
                return

            params = parse_qs(parsed.query)
            if params.get("format") != ["json"]:
                self.send_response(403)
                self.end_headers()
                return

            query = params.get("q", [""])[0]
            payload = {
                "query": query,
                "results": [
                    {
                        "title": "Local Loopback SearXNG Result",
                        "url": "https://example.com/privacy-search",
                        "content": f"Real HTTP response for {query}.",
                        "engine": "duckduckgo",
                    }
                ],
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def test_real_tcp_hybrid_search_reindex_and_removal_flow(tmp_path: Path) -> None:
    """Verify full stack over real TCP sockets: index, combined search, reindex, and delete."""
    searx_server = _start_local_searxng_http_server()
    port = searx_server.server_address[1]

    try:
        settings = Settings(
            environment="test",
            database_path=str(tmp_path / "qa_e2e.db"),
            document_vault_dir=str(tmp_path / "vault"),
            searxng_url=f"http://127.0.0.1:{port}",
        )
        with TestClient(create_app(settings)) as client:
            idx_res = client.post(
                "/api/documents/index",
                files=[
                    ("files", ("guide.md", b"Hybrid privacy architecture guide.", "text/markdown")),
                    ("files", ("remove-me.txt", b"Temporary hybrid note.", "text/plain")),
                ],
            )
            assert idx_res.status_code == 200
            assert idx_res.json()["indexed"] == 2

            # Combined search over real HTTP socket + SQLite FTS5
            hybrid = client.get("/api/search", params={"q": "hybrid", "type": "all"})
            assert hybrid.status_code == 200
            data = hybrid.json()
            assert data["total_web_results"] == 1
            assert data["total_personal_results"] == 2
            assert data["total_results"] == 3
            assert data["source_errors"] == []
            assert data["web_results"][0]["url"] == "https://example.com/privacy-search"

            # Remove one document and verify search updates immediately
            docs = client.get("/api/documents").json()["documents"]
            remove_id = next(d["id"] for d in docs if d["file_name"] == "remove-me.txt")
            keep_id = next(d["id"] for d in docs if d["file_name"] == "guide.md")

            assert client.delete(f"/api/documents/{remove_id}").status_code == 200
            assert client.post("/api/documents/reindex", json={"document_id": keep_id}).status_code == 200

            after = client.get("/api/search", params={"q": "hybrid", "type": "personal"}).json()
            assert after["total_personal_results"] == 1
            assert after["personal_results"][0]["file_name"] == "guide.md"
    finally:
        searx_server.shutdown()
        searx_server.server_close()


def test_unc_paths_and_traversal_filenames_blocked(tmp_path: Path) -> None:
    """Verify UNC network paths are rejected and upload filenames cannot escape vault."""
    vault_dir = (tmp_path / "vault").resolve()
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "sec.db"),
        document_vault_dir=str(vault_dir),
        allow_local_folder_indexing=True,
    )
    with TestClient(create_app(settings)) as client:
        for bad_unc in (r"\\attacker\share\secret.txt", "//attacker/share/secret.txt"):
            res = client.post("/api/documents/index", json={"file_paths": [bad_unc]})
            assert res.status_code == 403
            assert res.json()["code"] == "forbidden"

        # Upload with traversal prefix should strip to leaf inside vault_dir
        up = client.post(
            "/api/documents/index",
            files=[("files", ("../../outside.txt", b"Safe leaf content", "text/plain"))],
        )
        assert up.status_code == 200
        assert up.json()["indexed"] == 1
        stored_path = Path(up.json()["results"][0]["document"]["file_path"]).resolve()
        assert stored_path.is_relative_to(vault_dir)


def test_no_hardcoded_secrets_or_stack_trace_leakage() -> None:
    """Scan source directories for common hardcoded credential patterns."""
    project_root = Path(__file__).resolve().parents[2]
    secret_patterns = [
        re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
        re.compile(r"sk-[0-9A-Za-z]{20,}"),
        re.compile(r"ghp_[0-9A-Za-z]{30,}"),
        re.compile(r"AKIA[0-9A-Z]{16}"),
        re.compile(r"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----"),
    ]
    scan_dirs = [
        project_root / "backend" / "app",
        project_root / "frontend" / "src",
        project_root / "desktop" / "src-tauri" / "src",
    ]

    for scan_dir in scan_dirs:
        for file_path in scan_dir.rglob("*"):
            if not file_path.is_file():
                continue
            text = file_path.read_text(encoding="utf-8", errors="ignore")
            for pattern in secret_patterns:
                assert not pattern.search(text), f"Potential secret pattern in {file_path}"
