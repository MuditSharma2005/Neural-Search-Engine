"""Database domain model for locally indexed documents."""

from dataclasses import dataclass


@dataclass(frozen=True)
class DocumentRecord:
    """Represents a row in the local documents table."""

    id: str
    file_name: str
    file_path: str
    file_type: str
    file_size: int
    indexed_at: str
    modified_at: str
    content_hash: str
    indexing_status: str = "indexed"
    error_message: str | None = None
