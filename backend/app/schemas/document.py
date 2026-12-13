"""Pydantic schemas for indexed document endpoints."""

from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.models.document import DocumentRecord


class DocumentSchema(BaseModel):
    """Serialized representation of an indexed local document."""

    model_config = ConfigDict(from_attributes=True)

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

    @classmethod
    def from_record(cls, record: DocumentRecord) -> "DocumentSchema":
        return cls(
            id=record.id,
            file_name=record.file_name,
            file_path=record.file_path,
            file_type=record.file_type,
            file_size=record.file_size,
            indexed_at=record.indexed_at,
            modified_at=record.modified_at,
            content_hash=record.content_hash,
            indexing_status=record.indexing_status,
            error_message=record.error_message,
        )


class DocumentListResponse(BaseModel):
    """Response payload for GET /api/documents."""

    documents: list[DocumentSchema]
    total: int
    total_size_bytes: int


class DeleteDocumentResponse(BaseModel):
    """Response payload for DELETE /api/documents/{document_id}."""

    deleted: bool
    id: str


class LocalPathIndexRequest(BaseModel):
    """Explicit local file/folder authorization request (desktop/local mode only)."""

    folder_path: str | None = None
    file_paths: list[str] | None = None


class IndexingItemResult(BaseModel):
    """Per-file outcome in an indexing or reindexing batch."""

    file_name: str
    status: Literal["indexed", "unchanged", "duplicate", "failed"]
    document: DocumentSchema | None = None
    duplicate_of_id: str | None = None
    error: str | None = None


class IndexingBatchResponse(BaseModel):
    """Summary response returned by POST /api/documents/index and /reindex."""

    indexed: int
    unchanged: int
    duplicates: int
    failed: int
    results: list[IndexingItemResult]


class ReindexRequest(BaseModel):
    """Optional target document ID for POST /api/documents/reindex."""

    document_id: str | None = None


class ClearIndexResponse(BaseModel):
    """Response payload for clearing the local document index."""

    cleared_documents: int
    message: str
