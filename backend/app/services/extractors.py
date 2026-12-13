"""Document text extraction and SHA-256 hashing for PDF, DOCX, TXT, and MD files."""

import hashlib
from pathlib import Path

import docx
import pymupdf

SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".docx", ".md"}


class DocumentExtractionError(Exception):
    """Raised when a document is unsupported, encrypted, or corrupted."""


def normalize_file_type(filename_or_path: str) -> str:
    """Return normalized lowercase extension without leading dot, or 'unknown'."""
    suffix = Path(filename_or_path).suffix.lower()
    if suffix in SUPPORTED_EXTENSIONS:
        return suffix.lstrip(".")
    return "unknown"


def compute_file_sha256(file_path: Path) -> str:
    """Compute SHA-256 hex digest of a local file in streaming chunks."""
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        while chunk := handle.read(65536):
            digest.update(chunk)
    return digest.hexdigest()


def extract_text_from_file(file_path: Path, file_type: str) -> str:
    """Extract searchable plain text from PDF, DOCX, TXT, or MD files."""
    if file_type == "pdf":
        return _extract_pdf_text(file_path)
    if file_type == "docx":
        return _extract_docx_text(file_path)
    if file_type in {"txt", "md"}:
        return _extract_plain_text(file_path)
    raise DocumentExtractionError(f"Unsupported file type: {file_type}")


def _extract_pdf_text(file_path: Path) -> str:
    try:
        with pymupdf.open(str(file_path)) as pdf_doc:
            if pdf_doc.is_encrypted and not pdf_doc.authenticate(""):
                raise DocumentExtractionError("PDF document is password-protected.")
            chunks: list[str] = []
            for page in pdf_doc:
                text = page.get_text("text")
                if text:
                    chunks.append(text.strip())
            return "\n\n".join(part for part in chunks if part).strip()
    except DocumentExtractionError:
        raise
    except Exception as exc:
        raise DocumentExtractionError(f"Failed to read PDF file: {exc}") from exc


def _extract_docx_text(file_path: Path) -> str:
    try:
        document = docx.Document(str(file_path))
        parts: list[str] = []
        for paragraph in document.paragraphs:
            text = paragraph.text.strip()
            if text:
                parts.append(text)
        for table in document.tables:
            for row in table.rows:
                row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_cells:
                    parts.append(" | ".join(row_cells))
        return "\n".join(parts).strip()
    except Exception as exc:
        raise DocumentExtractionError(f"Failed to read DOCX file: {exc}") from exc


def _extract_plain_text(file_path: Path) -> str:
    raw = file_path.read_bytes()
    for encoding in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            return raw.decode(encoding).strip()
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace").strip()
