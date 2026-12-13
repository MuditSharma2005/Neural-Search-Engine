import { apiDelete, apiGet, apiPost, buildApiUrl } from "./apiClient";
import type {
  IndexedDocument,
  IndexedFilesSummary,
  IndexingBatchSummary,
  IndexingStatus,
  SupportedFileType,
} from "../types/files";

interface BackendDocument {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  indexed_at: string;
  modified_at: string;
  content_hash: string;
  indexing_status?: string;
  error_message?: string | null;
}

interface BackendDocumentListResponse {
  documents: BackendDocument[];
  total: number;
  total_size_bytes: number;
}

interface BackendIndexingItem {
  file_name: string;
  status: "indexed" | "unchanged" | "duplicate" | "failed";
  error?: string | null;
}

interface BackendIndexingBatchResponse {
  indexed: number;
  unchanged: number;
  duplicates: number;
  failed: number;
  results: BackendIndexingItem[];
}

export interface FilesService {
  listFiles(signal?: AbortSignal): Promise<IndexedFilesSummary>;
  uploadFiles(files: File[], signal?: AbortSignal): Promise<IndexingBatchSummary>;
  addFilePaths(filePaths: string[], signal?: AbortSignal): Promise<IndexingBatchSummary>;
  addFolderPath(folderPath: string, signal?: AbortSignal): Promise<IndexingBatchSummary>;
  reindexFile(documentId: string, signal?: AbortSignal): Promise<IndexingBatchSummary>;
  reindexAll(signal?: AbortSignal): Promise<IndexingBatchSummary>;
  removeFile(documentId: string, signal?: AbortSignal): Promise<void>;
  openFile(documentId: string, signal?: AbortSignal): Promise<void>;
}

const VALID_TYPES = new Set<SupportedFileType>(["pdf", "txt", "docx", "md"]);
const VALID_STATUSES = new Set<IndexingStatus>(["indexed", "indexing", "pending", "failed"]);

function mapDocument(doc: BackendDocument): IndexedDocument {
  const fileType = VALID_TYPES.has(doc.file_type as SupportedFileType)
    ? (doc.file_type as SupportedFileType)
    : "unknown";
  const status = VALID_STATUSES.has((doc.indexing_status ?? "indexed") as IndexingStatus)
    ? ((doc.indexing_status ?? "indexed") as IndexingStatus)
    : "indexed";

  return {
    id: doc.id,
    fileName: doc.file_name,
    filePath: doc.file_path,
    fileType,
    fileSize: doc.file_size,
    indexingStatus: status,
    indexedAt: doc.indexed_at,
    modifiedAt: doc.modified_at,
    errorMessage: doc.error_message ?? null,
  };
}

function mapBatchResponse(data: BackendIndexingBatchResponse): IndexingBatchSummary {
  return {
    indexed: data.indexed,
    unchanged: data.unchanged,
    duplicates: data.duplicates,
    failed: data.failed,
    results: data.results.map((item) => ({
      fileName: item.file_name,
      status: item.status,
      error: item.error ?? null,
    })),
  };
}

export function isLocalBackendEndpoint(): boolean {
  try {
    const parsed = new URL(buildApiUrl("/documents"));
    return (
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "::1" ||
      parsed.protocol === "tauri:"
    );
  } catch {
    return false;
  }
}

export const filesService: FilesService = {
  async listFiles(signal?: AbortSignal): Promise<IndexedFilesSummary> {
    const { data } = await apiGet<BackendDocumentListResponse>("/documents", signal);
    return {
      documents: data.documents.map(mapDocument),
      totalCount: data.total,
      totalSizeBytes: data.total_size_bytes,
      indexedFolders: [],
    };
  },

  async uploadFiles(files: File[], signal?: AbortSignal): Promise<IndexingBatchSummary> {
    if (!isLocalBackendEndpoint()) {
      throw new Error(
        "Refusing to upload personal files to a non-local backend URL. Configure a local backend on 127.0.0.1 or localhost."
      );
    }

    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }
    const { data } = await apiPost<BackendIndexingBatchResponse>(
      "/documents/index",
      formData,
      signal
    );
    return mapBatchResponse(data);
  },

  async addFilePaths(filePaths: string[], signal?: AbortSignal): Promise<IndexingBatchSummary> {
    const { data } = await apiPost<BackendIndexingBatchResponse>(
      "/documents/index",
      { file_paths: filePaths },
      signal
    );
    return mapBatchResponse(data);
  },

  async addFolderPath(folderPath: string, signal?: AbortSignal): Promise<IndexingBatchSummary> {
    const { data } = await apiPost<BackendIndexingBatchResponse>(
      "/documents/index",
      { folder_path: folderPath.trim() },
      signal
    );
    return mapBatchResponse(data);
  },

  async reindexFile(documentId: string, signal?: AbortSignal): Promise<IndexingBatchSummary> {
    const { data } = await apiPost<BackendIndexingBatchResponse>(
      "/documents/reindex",
      { document_id: documentId },
      signal
    );
    return mapBatchResponse(data);
  },

  async reindexAll(signal?: AbortSignal): Promise<IndexingBatchSummary> {
    const { data } = await apiPost<BackendIndexingBatchResponse>(
      "/documents/reindex",
      {},
      signal
    );
    return mapBatchResponse(data);
  },

  async removeFile(documentId: string, signal?: AbortSignal): Promise<void> {
    await apiDelete<void>(`/documents/${encodeURIComponent(documentId)}`, signal);
  },

  async openFile(documentId: string, signal?: AbortSignal): Promise<void> {
    await apiPost<void>(`/documents/${encodeURIComponent(documentId)}/open`, undefined, signal);
  },
};
