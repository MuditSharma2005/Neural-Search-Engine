"""Service layer for managing indexed document metadata."""

import logging
from pathlib import Path

from app.core.config import Settings
from app.core.exceptions import NotFoundError
from app.repositories.document_repository import DocumentRepository
from app.schemas.document import (
    ClearIndexResponse,
    DeleteDocumentResponse,
    DocumentListResponse,
    DocumentSchema,
)

logger = logging.getLogger(__name__)


class DocumentService:
    """Coordinates listing, retrieval, and deletion of indexed local documents."""

    def __init__(self, repository: DocumentRepository, settings: Settings | None = None) -> None:
        self._repository = repository
        self._settings = settings

    def list_documents(
        self,
        limit: int = 200,
        offset: int = 0,
        file_type: str | None = None,
        name_query: str | None = None,
    ) -> DocumentListResponse:
        records = self._repository.list_all(
            limit=limit,
            offset=offset,
            file_type=file_type,
            name_query=name_query,
        )
        total = self._repository.count_all(file_type=file_type, name_query=name_query)
        total_size_bytes = self._repository.total_size_bytes()
        return DocumentListResponse(
            documents=[DocumentSchema.from_record(record) for record in records],
            total=total,
            total_size_bytes=total_size_bytes,
        )

    def get_document(self, document_id: str) -> DocumentSchema:
        record = self._repository.get_by_id(document_id)
        if not record:
            raise NotFoundError(f"Document '{document_id}' was not found.")
        return DocumentSchema.from_record(record)

    def delete_document(self, document_id: str) -> DeleteDocumentResponse:
        existing = self._repository.get_by_id(document_id)
        if not existing:
            raise NotFoundError(f"Document '{document_id}' was not found.")

        self._repository.delete_by_id(document_id)
        self._cleanup_vault_file(existing.file_path)
        logger.info("Deleted document %s from local index", document_id)
        return DeleteDocumentResponse(deleted=True, id=document_id)

    def clear_index(self) -> ClearIndexResponse:
        records = self._repository.list_all(limit=10000, offset=0)
        cleared = self._repository.clear_all()
        for record in records:
            self._cleanup_vault_file(record.file_path)
        logger.info("Cleared %d documents from local index", cleared)
        return ClearIndexResponse(
            cleared_documents=cleared,
            message=f"Cleared {cleared} document(s) from the local index.",
        )

    def _cleanup_vault_file(self, stored_path: str) -> None:
        """Delete copied file only if it resides inside the managed document vault."""
        if not self._settings:
            return
        vault_dir = self._settings.resolved_vault_dir
        try:
            candidate = Path(stored_path).resolve()
            if candidate.is_relative_to(vault_dir) and candidate.is_file():
                candidate.unlink()
        except OSError:
            logger.warning("Failed to remove managed vault copy at %s", stored_path)
