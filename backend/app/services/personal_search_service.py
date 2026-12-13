"""Service layer for searching locally indexed personal documents via SQLite FTS5."""

import math
import time

from app.repositories.document_repository import DocumentRepository
from app.schemas.search import PersonalSearchResponse, PersonalSearchResultSchema


class PersonalSearchService:
    """Executes ranked full-text queries exclusively against local SQLite FTS5."""

    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    def search_personal(
        self,
        query: str,
        page: int = 1,
        limit: int = 20,
        file_type: str | None = None,
    ) -> PersonalSearchResponse:
        """Search local documents and return ranked, paginated matches."""
        started = time.perf_counter()
        offset = (page - 1) * limit
        matches, total_results = self._repository.search_fts(
            query=query,
            limit=limit,
            offset=offset,
            file_type=file_type,
        )

        items = [
            PersonalSearchResultSchema(
                id=record.id,
                document_id=record.id,
                file_name=record.file_name,
                file_path=record.file_path,
                file_type=record.file_type,
                file_size=record.file_size,
                snippet=snippet,
                # SQLite FTS5 BM25 returns negative scores (more negative = stronger match).
                score=round(abs(bm25_score), 6),
                modified_at=record.modified_at,
                indexed_at=record.indexed_at,
            )
            for record, snippet, bm25_score in matches
        ]

        total_pages = math.ceil(total_results / limit) if total_results > 0 else 0
        duration_ms = max(1, round((time.perf_counter() - started) * 1000))

        return PersonalSearchResponse(
            query=query,
            page=page,
            limit=limit,
            results=items,
            total_results=total_results,
            total_pages=total_pages,
            duration_ms=duration_ms,
        )
