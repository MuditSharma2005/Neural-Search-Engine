"""Pydantic request and response schemas."""

from app.schemas.document import (
    ClearIndexResponse,
    DeleteDocumentResponse,
    DocumentListResponse,
    DocumentSchema,
    IndexingBatchResponse,
    IndexingItemResult,
    LocalPathIndexRequest,
    ReindexRequest,
)
from app.schemas.health import DatabaseHealth, HealthResponse
from app.schemas.history import (
    ClearHistoryResponse,
    SearchHistoryCreateRequest,
    SearchHistoryItemSchema,
    SearchHistoryListResponse,
)
from app.schemas.search import (
    PersonalSearchResponse,
    PersonalSearchResultSchema,
    SearchSourceErrorSchema,
    UnifiedSearchResponse,
    WebSearchResponse,
    WebSearchResultSchema,
)
from app.schemas.settings import AppSettingsResponse, AppSettingsUpdateRequest

__all__ = [
    "AppSettingsResponse",
    "AppSettingsUpdateRequest",
    "ClearHistoryResponse",
    "ClearIndexResponse",
    "DatabaseHealth",
    "DeleteDocumentResponse",
    "DocumentListResponse",
    "DocumentSchema",
    "HealthResponse",
    "IndexingBatchResponse",
    "IndexingItemResult",
    "LocalPathIndexRequest",
    "PersonalSearchResponse",
    "PersonalSearchResultSchema",
    "ReindexRequest",
    "SearchHistoryCreateRequest",
    "SearchHistoryItemSchema",
    "SearchHistoryListResponse",
    "SearchSourceErrorSchema",
    "UnifiedSearchResponse",
    "WebSearchResponse",
    "WebSearchResultSchema",
]
