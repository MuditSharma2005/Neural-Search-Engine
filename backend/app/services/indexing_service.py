"""Personal document ingestion, hashing, deduplication, and reindexing service."""

from datetime import datetime, timezone
import hashlib
import logging
from pathlib import Path
import uuid

from fastapi import UploadFile

from app.core.config import Settings
from app.core.exceptions import NotFoundError, ValidationAppError
from app.models.document import DocumentRecord
from app.repositories.document_repository import DocumentRepository
from app.schemas.document import (
    DocumentSchema,
    IndexingBatchResponse,
    IndexingItemResult,
)
from app.services.extractors import (
    SUPPORTED_EXTENSIONS,
    DocumentExtractionError,
    compute_file_sha256,
    extract_text_from_file,
    normalize_file_type,
)
from app.utils.paths import (
    has_symlink_component,
    iter_safe_directory_files,
    sanitize_uploaded_filename,
    validate_authorized_local_path,
)

logger = logging.getLogger(__name__)


class DocumentIndexingService:
    """Extracts text from PDF/DOCX/TXT/MD files and indexes into SQLite FTS5."""

    def __init__(self, repository: DocumentRepository, settings: Settings) -> None:
        self._repository = repository
        self._settings = settings

    async def index_uploaded_files(self, files: list[UploadFile]) -> IndexingBatchResponse:
        """Validate, store locally in vault, extract text, and index browser-selected files."""
        if not files:
            raise ValidationAppError("At least one file must be provided for indexing.")

        vault_dir = self._settings.resolved_vault_dir
        vault_dir.mkdir(parents=True, exist_ok=True)
        max_bytes = self._settings.max_document_size_bytes

        results: list[IndexingItemResult] = []
        for upload in files:
            try:
                safe_name = sanitize_uploaded_filename(upload.filename)
            except ValidationAppError as exc:
                results.append(
                    IndexingItemResult(
                        file_name=upload.filename or "unknown",
                        status="failed",
                        error=exc.message,
                    )
                )
                continue

            file_type = normalize_file_type(safe_name)
            if file_type == "unknown":
                results.append(
                    IndexingItemResult(
                        file_name=safe_name,
                        status="failed",
                        error="Unsupported file type. Supported formats: PDF, TXT, DOCX, MD.",
                    )
                )
                continue

            raw_bytes, size_error = await self._read_upload_bounded(upload, max_bytes)
            if size_error or raw_bytes is None:
                results.append(
                    IndexingItemResult(
                        file_name=safe_name,
                        status="failed",
                        error=size_error or "Failed to read uploaded file.",
                    )
                )
                continue

            content_hash = hashlib.sha256(raw_bytes).hexdigest()

            # Detect duplicate content or existing identical file in vault.
            existing_duplicate = self._repository.find_by_content_hash(content_hash)
            if existing_duplicate is not None:
                status = (
                    "unchanged"
                    if existing_duplicate.file_name == safe_name
                    else "duplicate"
                )
                results.append(
                    IndexingItemResult(
                        file_name=safe_name,
                        status=status,
                        document=DocumentSchema.from_record(existing_duplicate),
                        duplicate_of_id=existing_duplicate.id,
                    )
                )
                continue

            # Persist safely inside vault directory using UUID prefix to avoid collisions.
            doc_id = str(uuid.uuid4())
            vault_file = (vault_dir / f"{doc_id}_{safe_name}").resolve()
            if not vault_file.is_relative_to(vault_dir):
                results.append(
                    IndexingItemResult(
                        file_name=safe_name,
                        status="failed",
                        error="Unsafe target path rejected.",
                    )
                )
                continue

            vault_file.write_bytes(raw_bytes)
            now_iso = datetime.now(timezone.utc).isoformat()
            outcome = self._extract_and_persist(
                file_path=vault_file,
                file_name=safe_name,
                file_type=file_type,
                file_size=len(raw_bytes),
                modified_at=now_iso,
                content_hash=content_hash,
                doc_id=doc_id,
                cleanup_on_fail=False,
            )
            results.append(outcome)

        return _summarize_batch(results)

    def index_local_paths(
        self,
        folder_path: str | None = None,
        file_paths: list[str] | None = None,
    ) -> IndexingBatchResponse:
        """Index files from explicitly authorized local paths (desktop/local mode only)."""
        if not folder_path and not file_paths:
            raise ValidationAppError("Provide either folder_path, file_paths, or uploaded files.")

        authorized_roots = self._settings.authorized_index_dir_paths
        allow_local = self._settings.allow_local_folder_indexing
        candidate_files: list[Path] = []

        if folder_path:
            validated_folder = validate_authorized_local_path(
                raw_path=folder_path,
                authorized_roots=authorized_roots,
                allow_local_indexing=allow_local,
            )
            if not validated_folder.is_dir():
                raise ValidationAppError("folder_path must refer to an existing directory.")
            candidate_files.extend(
                iter_safe_directory_files(validated_folder, SUPPORTED_EXTENSIONS)
            )

        if file_paths:
            for raw_file in file_paths:
                validated_file = validate_authorized_local_path(
                    raw_path=raw_file,
                    authorized_roots=authorized_roots,
                    allow_local_indexing=allow_local,
                )
                if not validated_file.is_file():
                    raise ValidationAppError(f"Not a regular file: {raw_file}")
                candidate_files.append(validated_file)

        # Deduplicate resolved paths in order
        unique_paths = list(dict.fromkeys(candidate_files))
        results = [self._index_single_local_file(path) for path in unique_paths]
        return _summarize_batch(results)

    def reindex(self, document_id: str | None = None) -> IndexingBatchResponse:
        """Re-extract and re-index a single document or all stored documents."""
        if document_id:
            record = self._repository.get_by_id(document_id)
            if not record:
                raise NotFoundError(f"Document '{document_id}' was not found.")
            targets = [record]
        else:
            targets = self._repository.list_all(limit=10000, offset=0)

        results: list[IndexingItemResult] = []
        for record in targets:
            path = Path(record.file_path)
            if not path.exists() or not path.is_file() or has_symlink_component(path):
                failed_record = DocumentRecord(
                    id=record.id,
                    file_name=record.file_name,
                    file_path=record.file_path,
                    file_type=record.file_type,
                    file_size=record.file_size,
                    indexed_at=datetime.now(timezone.utc).isoformat(),
                    modified_at=record.modified_at,
                    content_hash=record.content_hash,
                    indexing_status="failed",
                    error_message="Source file is missing or inaccessible on disk.",
                )
                saved = self._repository.upsert_with_content(failed_record, "")
                results.append(
                    IndexingItemResult(
                        file_name=record.file_name,
                        status="failed",
                        document=DocumentSchema.from_record(saved),
                        error=failed_record.error_message,
                    )
                )
                continue

            results.append(
                self._index_single_local_file(
                    path,
                    force=True,
                    existing_id=record.id,
                    display_name=record.file_name,
                )
            )

        return _summarize_batch(results)

    def _index_single_local_file(
        self,
        file_path: Path,
        force: bool = False,
        existing_id: str | None = None,
        display_name: str | None = None,
    ) -> IndexingItemResult:
        file_name = display_name or file_path.name
        file_type = normalize_file_type(file_name)
        if file_type == "unknown":
            return IndexingItemResult(
                file_name=file_name,
                status="failed",
                error="Unsupported file type. Supported formats: PDF, TXT, DOCX, MD.",
            )

        stat = file_path.stat()
        if stat.st_size > self._settings.max_document_size_bytes:
            return IndexingItemResult(
                file_name=file_name,
                status="failed",
                error=f"File exceeds maximum size limit of {self._settings.max_document_size_mb} MB.",
            )

        content_hash = compute_file_sha256(file_path)
        modified_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
        resolved_str = str(file_path.resolve())

        existing = self._repository.get_by_file_path(resolved_str)
        if (
            not force
            and existing is not None
            and existing.content_hash == content_hash
            and existing.indexing_status == "indexed"
        ):
            return IndexingItemResult(
                file_name=file_name,
                status="unchanged",
                document=DocumentSchema.from_record(existing),
            )

        target_id = existing_id or (existing.id if existing else str(uuid.uuid4()))

        if not force and existing is None:
            duplicate = self._repository.find_by_content_hash(content_hash)
            if duplicate is not None:
                return IndexingItemResult(
                    file_name=file_name,
                    status="duplicate",
                    document=DocumentSchema.from_record(duplicate),
                    duplicate_of_id=duplicate.id,
                )

        return self._extract_and_persist(
            file_path=file_path,
            file_name=file_name,
            file_type=file_type,
            file_size=stat.st_size,
            modified_at=modified_at,
            content_hash=content_hash,
            doc_id=target_id,
        )

    def _extract_and_persist(
        self,
        file_path: Path,
        file_name: str,
        file_type: str,
        file_size: int,
        modified_at: str,
        content_hash: str,
        doc_id: str,
        cleanup_on_fail: bool = False,
    ) -> IndexingItemResult:
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            extracted_text = extract_text_from_file(file_path, file_type)
            record = DocumentRecord(
                id=doc_id,
                file_name=file_name,
                file_path=str(file_path),
                file_type=file_type,
                file_size=file_size,
                indexed_at=now_iso,
                modified_at=modified_at,
                content_hash=content_hash,
                indexing_status="indexed",
                error_message=None,
            )
            saved = self._repository.upsert_with_content(record, extracted_text)
            return IndexingItemResult(
                file_name=file_name,
                status="indexed",
                document=DocumentSchema.from_record(saved),
            )
        except DocumentExtractionError as exc:
            logger.warning("Failed to extract text from %s: %s", file_name, exc)
            if cleanup_on_fail and file_path.exists():
                file_path.unlink(missing_ok=True)
            failed_record = DocumentRecord(
                id=doc_id,
                file_name=file_name,
                file_path=str(file_path),
                file_type=file_type,
                file_size=file_size,
                indexed_at=now_iso,
                modified_at=modified_at,
                content_hash=content_hash,
                indexing_status="failed",
                error_message=str(exc),
            )
            saved = self._repository.upsert_with_content(failed_record, "")
            return IndexingItemResult(
                file_name=file_name,
                status="failed",
                document=DocumentSchema.from_record(saved),
                error=str(exc),
            )

    async def _read_upload_bounded(
        self, upload: UploadFile, max_bytes: int
    ) -> tuple[bytes | None, str | None]:
        chunks: list[bytes] = []
        total = 0
        while True:
            chunk = await upload.read(65536)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                return None, f"File exceeds maximum size limit of {self._settings.max_document_size_mb} MB."
            chunks.append(chunk)
        return b"".join(chunks), None


def _summarize_batch(results: list[IndexingItemResult]) -> IndexingBatchResponse:
    indexed = sum(1 for r in results if r.status == "indexed")
    unchanged = sum(1 for r in results if r.status == "unchanged")
    duplicates = sum(1 for r in results if r.status == "duplicate")
    failed = sum(1 for r in results if r.status == "failed")
    return IndexingBatchResponse(
        indexed=indexed,
        unchanged=unchanged,
        duplicates=duplicates,
        failed=failed,
        results=results,
    )
