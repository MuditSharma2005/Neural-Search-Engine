"""API routes for personal document indexing, management, reindexing, and removal."""

from fastapi import APIRouter, Body, Depends, Query, Request
from pydantic import ValidationError as PydanticValidationError
from starlette.datastructures import UploadFile as StarletteUploadFile

from app.api.dependencies import get_document_service, get_indexing_service
from app.core.exceptions import ValidationAppError
from app.schemas.document import (
    ClearIndexResponse,
    DeleteDocumentResponse,
    DocumentListResponse,
    DocumentSchema,
    IndexingBatchResponse,
    LocalPathIndexRequest,
    ReindexRequest,
)
from app.services.document_service import DocumentService
from app.services.indexing_service import DocumentIndexingService

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post(
    "/index",
    response_model=IndexingBatchResponse,
    summary="Index uploaded files or explicitly authorized local folders",
)
async def index_documents(
    request: Request,
    service: DocumentIndexingService = Depends(get_indexing_service),
) -> IndexingBatchResponse:
    """Accept multipart uploaded files (browser) or authorized folder paths (desktop mode)."""
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        uploads = [
            item
            for item in form.getlist("files")
            if isinstance(item, StarletteUploadFile)
        ]
        return await service.index_uploaded_files(uploads)

    if "application/json" in content_type:
        raw_body = await request.json()
        try:
            payload = LocalPathIndexRequest.model_validate(raw_body)
        except PydanticValidationError as exc:
            raise ValidationAppError(f"Invalid indexing request: {exc}") from exc
        return service.index_local_paths(
            folder_path=payload.folder_path,
            file_paths=payload.file_paths,
        )

    raise ValidationAppError(
        "Send multipart/form-data with 'files' or application/json with authorized local paths."
    )


@router.post(
    "/reindex",
    response_model=IndexingBatchResponse,
    summary="Reindex one or all stored personal documents",
)
def reindex_documents(
    payload: ReindexRequest | None = Body(default=None),
    service: DocumentIndexingService = Depends(get_indexing_service),
) -> IndexingBatchResponse:
    """Re-extract and refresh FTS5 entries for one document or the entire local index."""
    document_id = payload.document_id if payload else None
    return service.reindex(document_id=document_id)


@router.delete(
    "/index",
    response_model=ClearIndexResponse,
    summary="Clear all documents from the local index",
)
def clear_document_index(
    service: DocumentService = Depends(get_document_service),
) -> ClearIndexResponse:
    """Remove all indexed documents and FTS5 entries from local SQLite storage."""
    return service.clear_index()


@router.get(
    "",
    response_model=DocumentListResponse,
    summary="List indexed local documents",
)
def list_documents(
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    file_type: str | None = Query(default=None),
    q: str | None = Query(default=None, description="Optional filename filter"),
    service: DocumentService = Depends(get_document_service),
) -> DocumentListResponse:
    """Return metadata for documents stored in the local SQLite database."""
    return service.list_documents(
        limit=limit,
        offset=offset,
        file_type=file_type,
        name_query=q,
    )


@router.get(
    "/{document_id}",
    response_model=DocumentSchema,
    summary="Get metadata for a single indexed document",
)
def get_document(
    document_id: str,
    service: DocumentService = Depends(get_document_service),
) -> DocumentSchema:
    """Return a single document record by ID or 404 if not found."""
    return service.get_document(document_id)


@router.delete(
    "/{document_id}",
    response_model=DeleteDocumentResponse,
    summary="Remove an indexed document by ID",
)
def delete_document(
    document_id: str,
    service: DocumentService = Depends(get_document_service),
) -> DeleteDocumentResponse:
    """Delete a document and its FTS5 full-text entry from local storage."""
    return service.delete_document(document_id)
