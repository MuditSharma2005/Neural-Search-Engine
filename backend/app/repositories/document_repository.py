"""Parameterized SQLite + FTS5 repository for indexed documents."""

import re
import sqlite3

from app.database.connection import get_db_connection
from app.models.document import DocumentRecord

_FTS_TOKEN_PATTERN = re.compile(r"\w+", re.UNICODE)


def _row_to_document(row: sqlite3.Row) -> DocumentRecord:
    return DocumentRecord(
        id=str(row["id"]),
        file_name=str(row["file_name"]),
        file_path=str(row["file_path"]),
        file_type=str(row["file_type"]),
        file_size=int(row["file_size"]),
        indexed_at=str(row["indexed_at"]),
        modified_at=str(row["modified_at"]),
        content_hash=str(row["content_hash"]),
        indexing_status=str(row["indexing_status"]),
        error_message=str(row["error_message"]) if row["error_message"] is not None else None,
    )


def build_safe_fts_query(raw_query: str) -> str:
    """Convert raw user text into safe quoted FTS5 terms to avoid syntax errors."""
    tokens = _FTS_TOKEN_PATTERN.findall(raw_query)
    if not tokens:
        return ""
    return " ".join(f'"{token}"' for token in tokens)


def build_safe_prefix_fts_query(raw_query: str) -> str:
    """Build a sanitized FTS5 query with a trailing prefix wildcard for autocomplete."""
    tokens = _FTS_TOKEN_PATTERN.findall(raw_query)
    if not tokens:
        return ""
    if len(tokens) == 1:
        return f'"{tokens[0]}"*'
    prefix_terms = " ".join(f'"{token}"' for token in tokens[:-1])
    return f'{prefix_terms} "{tokens[-1]}"*'


class DocumentRepository:
    """Handles persistence of document metadata and FTS5 full-text entries."""

    def __init__(self, database_path: str) -> None:
        self._database_path = database_path

    def list_all(
        self,
        limit: int = 200,
        offset: int = 0,
        file_type: str | None = None,
        name_query: str | None = None,
    ) -> list[DocumentRecord]:
        """Return indexed documents ordered from most recently indexed."""
        clauses, params = _build_filter_clauses(file_type=file_type, name_query=name_query)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT id, file_name, file_path, file_type, file_size,
                   indexed_at, modified_at, content_hash,
                   indexing_status, error_message
            FROM documents
            {where_sql}
            ORDER BY indexed_at DESC, file_name ASC
            LIMIT ? OFFSET ?;
        """
        with get_db_connection(self._database_path) as connection:
            rows = connection.execute(sql, (*params, limit, offset)).fetchall()
        return [_row_to_document(row) for row in rows]

    def count_all(
        self,
        file_type: str | None = None,
        name_query: str | None = None,
    ) -> int:
        """Return total count of matching documents."""
        clauses, params = _build_filter_clauses(file_type=file_type, name_query=name_query)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with get_db_connection(self._database_path) as connection:
            row = connection.execute(
                f"SELECT COUNT(*) AS cnt FROM documents {where_sql};",
                params,
            ).fetchone()
        return int(row["cnt"]) if row else 0

    def total_size_bytes(self) -> int:
        """Return total byte size across all stored documents."""
        with get_db_connection(self._database_path) as connection:
            row = connection.execute(
                "SELECT COALESCE(SUM(file_size), 0) AS total_bytes FROM documents;"
            ).fetchone()
        return int(row["total_bytes"]) if row else 0

    def get_by_id(self, document_id: str) -> DocumentRecord | None:
        """Fetch a single document record by its ID."""
        with get_db_connection(self._database_path) as connection:
            row = connection.execute(
                """
                SELECT id, file_name, file_path, file_type, file_size,
                       indexed_at, modified_at, content_hash,
                       indexing_status, error_message
                FROM documents
                WHERE id = ?;
                """,
                (document_id,),
            ).fetchone()
        return _row_to_document(row) if row else None

    def get_by_file_path(self, file_path: str) -> DocumentRecord | None:
        """Fetch a single document record by its normalized file path."""
        with get_db_connection(self._database_path) as connection:
            row = connection.execute(
                """
                SELECT id, file_name, file_path, file_type, file_size,
                       indexed_at, modified_at, content_hash,
                       indexing_status, error_message
                FROM documents
                WHERE file_path = ?;
                """,
                (file_path,),
            ).fetchone()
        return _row_to_document(row) if row else None

    def find_by_content_hash(
        self,
        content_hash: str,
        exclude_id: str | None = None,
    ) -> DocumentRecord | None:
        """Find an already-indexed document matching the given SHA-256 content hash."""
        with get_db_connection(self._database_path) as connection:
            if exclude_id:
                row = connection.execute(
                    """
                    SELECT id, file_name, file_path, file_type, file_size,
                           indexed_at, modified_at, content_hash,
                           indexing_status, error_message
                    FROM documents
                    WHERE content_hash = ? AND indexing_status = 'indexed' AND id != ?
                    LIMIT 1;
                    """,
                    (content_hash, exclude_id),
                ).fetchone()
            else:
                row = connection.execute(
                    """
                    SELECT id, file_name, file_path, file_type, file_size,
                           indexed_at, modified_at, content_hash,
                           indexing_status, error_message
                    FROM documents
                    WHERE content_hash = ? AND indexing_status = 'indexed'
                    LIMIT 1;
                    """,
                    (content_hash,),
                ).fetchone()
        return _row_to_document(row) if row else None

    def upsert_with_content(self, record: DocumentRecord, extracted_text: str) -> DocumentRecord:
        """Atomically insert or update a document and its FTS5 full-text entry."""
        with get_db_connection(self._database_path) as connection:
            existing = connection.execute(
                "SELECT id FROM documents WHERE file_path = ?;",
                (record.file_path,),
            ).fetchone()
            target_id = str(existing["id"]) if existing else record.id

            connection.execute(
                """
                INSERT INTO documents (
                    id, file_name, file_path, file_type, file_size,
                    indexed_at, modified_at, content_hash,
                    indexing_status, error_message
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(file_path) DO UPDATE SET
                    file_name = excluded.file_name,
                    file_type = excluded.file_type,
                    file_size = excluded.file_size,
                    indexed_at = excluded.indexed_at,
                    modified_at = excluded.modified_at,
                    content_hash = excluded.content_hash,
                    indexing_status = excluded.indexing_status,
                    error_message = excluded.error_message;
                """,
                (
                    target_id,
                    record.file_name,
                    record.file_path,
                    record.file_type,
                    record.file_size,
                    record.indexed_at,
                    record.modified_at,
                    record.content_hash,
                    record.indexing_status,
                    record.error_message,
                ),
            )

            # Maintain FTS5 index separately from metadata table.
            connection.execute(
                "DELETE FROM documents_fts WHERE document_id = ?;",
                (target_id,),
            )
            if record.indexing_status == "indexed":
                connection.execute(
                    """
                    INSERT INTO documents_fts (document_id, file_name, content)
                    VALUES (?, ?, ?);
                    """,
                    (target_id, record.file_name, extracted_text),
                )
            connection.commit()

        return DocumentRecord(
            id=target_id,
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

    def search_fts(
        self,
        query: str,
        limit: int = 20,
        offset: int = 0,
        file_type: str | None = None,
    ) -> tuple[list[tuple[DocumentRecord, str, float]], int]:
        """Search documents via FTS5 weighted BM25 ranking with pagination."""
        safe_query = build_safe_fts_query(query)
        if not safe_query:
            return [], 0

        extra_where = ""
        params: list[object] = [safe_query]
        if file_type and file_type != "all":
            extra_where = "AND d.file_type = ?"
            params.append(file_type.lower())

        with get_db_connection(self._database_path) as connection:
            count_row = connection.execute(
                f"""
                SELECT COUNT(*) AS cnt
                FROM documents_fts
                INNER JOIN documents AS d ON d.id = documents_fts.document_id
                WHERE documents_fts MATCH ?
                  AND d.indexing_status = 'indexed'
                  {extra_where};
                """,
                params,
            ).fetchone()
            total_matches = int(count_row["cnt"]) if count_row else 0

            if total_matches == 0:
                return [], 0

            rows = connection.execute(
                f"""
                SELECT
                    d.id, d.file_name, d.file_path, d.file_type, d.file_size,
                    d.indexed_at, d.modified_at, d.content_hash,
                    d.indexing_status, d.error_message,
                    snippet(documents_fts, 2, '', '', '...', 24) AS match_snippet,
                    substr(documents_fts.content, 1, 220) AS content_preview,
                    bm25(documents_fts, 0.0, 2.0, 1.0) AS bm25_score
                FROM documents_fts
                INNER JOIN documents AS d ON d.id = documents_fts.document_id
                WHERE documents_fts MATCH ?
                  AND d.indexing_status = 'indexed'
                  {extra_where}
                ORDER BY bm25_score ASC, d.indexed_at DESC
                LIMIT ? OFFSET ?;
                """,
                (*params, limit, offset),
            ).fetchall()

        results: list[tuple[DocumentRecord, str, float]] = []
        for row in rows:
            snippet_text = str(row["match_snippet"] or "").strip()
            if not snippet_text:
                snippet_text = str(row["content_preview"] or "").strip()
            results.append(
                (
                    _row_to_document(row),
                    snippet_text,
                    float(row["bm25_score"]),
                )
            )
        return results, total_matches

    def suggest_local(
        self,
        query: str,
        limit: int = 5,
    ) -> list[tuple[DocumentRecord, str, str]]:
        """Suggest indexed documents and extracted content phrases matching a partial query."""
        cleaned = query.strip()
        if not cleaned:
            return []

        lowered = cleaned.lower()
        prefix_like = f"{lowered}%"
        contains_like = f"%{lowered}%"
        fts_prefix_query = build_safe_prefix_fts_query(cleaned)

        suggestions: list[tuple[DocumentRecord, str, str]] = []
        seen_doc_ids: set[str] = set()

        with get_db_connection(self._database_path) as connection:
            name_rows = connection.execute(
                """
                SELECT
                    d.id, d.file_name, d.file_path, d.file_type, d.file_size,
                    d.indexed_at, d.modified_at, d.content_hash,
                    d.indexing_status, d.error_message,
                    '' AS matched_snippet
                FROM documents AS d
                WHERE d.indexing_status = 'indexed'
                  AND LOWER(d.file_name) LIKE ?
                ORDER BY
                    CASE WHEN LOWER(d.file_name) LIKE ? THEN 0 ELSE 1 END ASC,
                    d.indexed_at DESC
                LIMIT ?;
                """,
                (contains_like, prefix_like, limit),
            ).fetchall()

            for row in name_rows:
                doc = _row_to_document(row)
                seen_doc_ids.add(doc.id)
                suggestions.append((doc, "", "filename"))

            if fts_prefix_query:
                fts_rows = connection.execute(
                    """
                    SELECT
                        d.id, d.file_name, d.file_path, d.file_type, d.file_size,
                        d.indexed_at, d.modified_at, d.content_hash,
                        d.indexing_status, d.error_message,
                        snippet(documents_fts, 2, '', '', ' ', 16) AS matched_snippet,
                        bm25(documents_fts, 0.0, 2.0, 1.0) AS bm25_score
                    FROM documents_fts
                    INNER JOIN documents AS d ON d.id = documents_fts.document_id
                    WHERE documents_fts MATCH ?
                      AND d.indexing_status = 'indexed'
                    ORDER BY bm25_score ASC, d.indexed_at DESC
                    LIMIT ?;
                    """,
                    (fts_prefix_query, limit * 2),
                ).fetchall()

                for row in fts_rows:
                    doc = _row_to_document(row)
                    snippet_text = str(row["matched_snippet"] or "").strip()
                    if doc.id in seen_doc_ids and not snippet_text:
                        continue
                    suggestions.append((doc, snippet_text, "content"))
                    if len(suggestions) >= limit * 2:
                        break

        return suggestions

    def delete_by_id(self, document_id: str) -> bool:
        """Delete a document and its FTS5 entry atomically. Return True if deleted."""
        with get_db_connection(self._database_path) as connection:
            connection.execute(
                "DELETE FROM documents_fts WHERE document_id = ?;",
                (document_id,),
            )
            cursor = connection.execute(
                "DELETE FROM documents WHERE id = ?;",
                (document_id,),
            )
            connection.commit()
            return cursor.rowcount > 0

    def clear_all(self) -> int:
        """Remove all documents and FTS5 index entries. Return count removed."""
        with get_db_connection(self._database_path) as connection:
            connection.execute("DELETE FROM documents_fts;")
            cursor = connection.execute("DELETE FROM documents;")
            connection.commit()
            return cursor.rowcount


def _build_filter_clauses(
    file_type: str | None = None,
    name_query: str | None = None,
) -> tuple[list[str], list[object]]:
    clauses: list[str] = []
    params: list[object] = []
    if file_type and file_type != "all":
        clauses.append("file_type = ?")
        params.append(file_type.lower())
    if name_query and name_query.strip():
        clauses.append("LOWER(file_name) LIKE ?")
        params.append(f"%{name_query.strip().lower()}%")
    return clauses, params
