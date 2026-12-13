"""Tests for Phase 5 personal document indexing, security, extraction, and FTS5 search."""

from pathlib import Path

import docx
from fastapi.testclient import TestClient
import pymupdf

from app.core.config import Settings
from app.main import create_app


def _create_sample_pdf(path: Path, text: str) -> None:
    pdf = pymupdf.open()
    page = pdf.new_page()
    page.insert_text((72, 72), text)
    pdf.save(str(path))
    pdf.close()


def _create_sample_docx(path: Path, text: str) -> None:
    document = docx.Document()
    document.add_paragraph(text)
    document.save(str(path))


def test_upload_indexing_pdf_docx_txt_md_and_personal_search(tmp_path: Path) -> None:
    """Verify real PDF/DOCX/TXT/MD extraction, FTS5 ranking, snippets, pagination, and CRUD."""
    pdf_path = tmp_path / "research-paper.pdf"
    docx_path = tmp_path / "meeting-notes.docx"
    txt_path = tmp_path / "journal.txt"
    md_path = tmp_path / "quantum-notes.md"

    _create_sample_pdf(pdf_path, "Hybrid privacy search architecture using SQLite FTS5.")
    _create_sample_docx(docx_path, "Action items for quantum cryptography review.")
    txt_path.write_text("Daily log discussing quantum entanglement experiments.", encoding="utf-8")
    md_path.write_text("# Quantum Computing\nQuantum gates and local notes.", encoding="utf-8")

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "personal.db"),
        document_vault_dir=str(tmp_path / "vault"),
    )
    app = create_app(settings)

    with TestClient(app) as client:
        files_payload = [
            ("files", ("research-paper.pdf", pdf_path.read_bytes(), "application/pdf")),
            (
                "files",
                (
                    "meeting-notes.docx",
                    docx_path.read_bytes(),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ),
            ),
            ("files", ("journal.txt", txt_path.read_bytes(), "text/plain")),
            ("files", ("quantum-notes.md", md_path.read_bytes(), "text/markdown")),
        ]
        idx_res = client.post("/api/documents/index", files=files_payload)
        assert idx_res.status_code == 200
        batch = idx_res.json()
        assert batch["indexed"] == 4
        assert batch["failed"] == 0

        # List & get single document
        list_res = client.get("/api/documents")
        assert list_res.status_code == 200
        assert list_res.json()["total"] == 4

        first_doc_id = list_res.json()["documents"][0]["id"]
        get_res = client.get(f"/api/documents/{first_doc_id}")
        assert get_res.status_code == 200
        assert get_res.json()["id"] == first_doc_id

        # Search 'quantum' across 3 matching docs with pagination
        page1 = client.get("/api/search/personal", params={"q": "quantum", "page": 1, "limit": 2})
        assert page1.status_code == 200
        p1_data = page1.json()
        assert p1_data["total_results"] == 3
        assert p1_data["total_pages"] == 2
        assert len(p1_data["results"]) == 2
        # Title match 'quantum-notes.md' should rank first due to higher file_name BM25 weight
        assert p1_data["results"][0]["file_name"] == "quantum-notes.md"
        assert p1_data["results"][0]["source"] == "personal"
        assert p1_data["results"][0]["snippet"]

        page2 = client.get("/api/search/personal", params={"q": "quantum", "page": 2, "limit": 2})
        assert page2.status_code == 200
        assert len(page2.json()["results"]) == 1

        # Search PDF content specifically
        pdf_search = client.get("/api/search/personal", params={"q": "FTS5"})
        assert pdf_search.status_code == 200
        assert pdf_search.json()["total_results"] == 1
        assert pdf_search.json()["results"][0]["file_type"] == "pdf"

        # Duplicate upload detection (same content, different name)
        dup_res = client.post(
            "/api/documents/index",
            files=[("files", ("copy-notes.md", md_path.read_bytes(), "text/markdown"))],
        )
        assert dup_res.status_code == 200
        assert dup_res.json()["duplicates"] == 1
        assert dup_res.json()["results"][0]["status"] == "duplicate"

        # Reindex single document
        reindex_res = client.post("/api/documents/reindex", json={"document_id": first_doc_id})
        assert reindex_res.status_code == 200
        assert reindex_res.json()["indexed"] == 1

        # Delete document removes metadata & vault copy
        del_res = client.delete(f"/api/documents/{first_doc_id}")
        assert del_res.status_code == 200
        assert client.get(f"/api/documents/{first_doc_id}").status_code == 404


def test_corrupted_unsupported_and_oversized_files_handled_gracefully(tmp_path: Path) -> None:
    """Verify unsupported extensions, oversized uploads, and corrupted PDFs never crash batch."""
    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "errors.db"),
        document_vault_dir=str(tmp_path / "vault"),
        max_document_size_mb=1,
    )
    app = create_app(settings)

    oversized_bytes = b"A" * (1024 * 1024 + 128)
    corrupted_pdf = b"%PDF-1.4\nnot-a-valid-pdf-stream"

    with TestClient(app) as client:
        res = client.post(
            "/api/documents/index",
            files=[
                ("files", ("malware.exe", b"MZ...", "application/octet-stream")),
                ("files", ("huge.txt", oversized_bytes, "text/plain")),
                ("files", ("broken.pdf", corrupted_pdf, "application/pdf")),
                ("files", ("valid.txt", b"Clean text file content", "text/plain")),
            ],
        )
        assert res.status_code == 200
        data = res.json()
        assert data["indexed"] == 1
        assert data["failed"] == 3
        statuses = {item["file_name"]: item["status"] for item in data["results"]}
        assert statuses == {
            "malware.exe": "failed",
            "huge.txt": "failed",
            "broken.pdf": "failed",
            "valid.txt": "indexed",
        }


def test_local_folder_security_and_modified_detection(tmp_path: Path) -> None:
    """Verify path authorization blocks untrusted web paths, traversal, and detects modified files."""
    allowed_dir = tmp_path / "allowed"
    outside_dir = tmp_path / "outside"
    allowed_dir.mkdir()
    outside_dir.mkdir()

    note_file = allowed_dir / "roadmap.md"
    note_file.write_text("Initial roadmap milestone one.", encoding="utf-8")
    (outside_dir / "secret.txt").write_text("Outside directory secret.", encoding="utf-8")

    # 1. Browser-only default (allow_local_folder_indexing=False) must reject folder_path with 403
    browser_settings = Settings(
        environment="test",
        database_path=str(tmp_path / "browser.db"),
        allow_local_folder_indexing=False,
    )
    with TestClient(create_app(browser_settings)) as browser_client:
        blocked = browser_client.post(
            "/api/documents/index",
            json={"folder_path": str(allowed_dir)},
        )
        assert blocked.status_code == 403

    # 2. Desktop/local mode with authorized_index_dirs enforces root & detects file changes
    desktop_settings = Settings(
        environment="test",
        database_path=str(tmp_path / "desktop.db"),
        allow_local_folder_indexing=True,
        authorized_index_dirs=str(allowed_dir),
    )
    with TestClient(create_app(desktop_settings)) as desktop_client:
        # Outside authorized root -> 403
        outside_res = desktop_client.post(
            "/api/documents/index",
            json={"folder_path": str(outside_dir)},
        )
        assert outside_res.status_code == 403

        # Traversal '..' -> 400
        traversal_res = desktop_client.post(
            "/api/documents/index",
            json={"folder_path": f"{allowed_dir}\\..\\outside"},
        )
        assert traversal_res.status_code == 400

        # Valid authorized folder -> indexes roadmap.md
        ok_res = desktop_client.post(
            "/api/documents/index",
            json={"folder_path": str(allowed_dir)},
        )
        assert ok_res.status_code == 200
        assert ok_res.json()["indexed"] == 1

        # Re-indexing unchanged folder skips file
        unchanged_res = desktop_client.post(
            "/api/documents/index",
            json={"folder_path": str(allowed_dir)},
        )
        assert unchanged_res.status_code == 200
        assert unchanged_res.json()["unchanged"] == 1

        # Modifying file triggers re-extraction and updates FTS5 index
        note_file.write_text("Updated roadmap milestone zephyr.", encoding="utf-8")
        mod_res = desktop_client.post(
            "/api/documents/index",
            json={"folder_path": str(allowed_dir)},
        )
        assert mod_res.status_code == 200
        assert mod_res.json()["indexed"] == 1

        search_res = desktop_client.get("/api/search/personal", params={"q": "zephyr"})
        assert search_res.status_code == 200
        assert search_res.json()["total_results"] == 1


def test_symlink_rejected_for_local_indexing(tmp_path: Path, monkeypatch) -> None:
    """Verify symbolic links are rejected when validating authorized local paths."""
    allowed_dir = tmp_path / "allowed"
    allowed_dir.mkdir()
    symlink_target = allowed_dir / "linked.md"
    symlink_target.write_text("Symlinked content.", encoding="utf-8")

    real_is_symlink = Path.is_symlink

    def fake_is_symlink(self: Path) -> bool:
        if self == symlink_target:
            return True
        return real_is_symlink(self)

    monkeypatch.setattr(Path, "is_symlink", fake_is_symlink)

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "symlink.db"),
        allow_local_folder_indexing=True,
        authorized_index_dirs=str(allowed_dir),
    )
    with TestClient(create_app(settings)) as client:
        res = client.post(
            "/api/documents/index",
            json={"file_paths": [str(symlink_target)]},
        )
        assert res.status_code == 403
        assert res.json()["code"] == "forbidden"
