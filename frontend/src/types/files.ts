export type SupportedFileType = "pdf" | "txt" | "docx" | "md" | "unknown";

export type IndexingStatus = "indexed" | "indexing" | "pending" | "failed";

export interface IndexedDocument {
  id: string;
  fileName: string;
  filePath: string;
  fileType: SupportedFileType;
  fileSize: number;
  indexingStatus: IndexingStatus;
  indexedAt: string | null;
  modifiedAt: string | null;
  errorMessage?: string | null;
}

export interface IndexedFilesSummary {
  documents: IndexedDocument[];
  totalCount: number;
  totalSizeBytes: number;
  indexedFolders: string[];
}

export interface AddFolderRequest {
  folderPath: string;
}

export interface IndexingItemOutcome {
  fileName: string;
  status: "indexed" | "unchanged" | "duplicate" | "failed";
  error?: string | null;
}

export interface IndexingBatchSummary {
  indexed: number;
  unchanged: number;
  duplicates: number;
  failed: number;
  results: IndexingItemOutcome[];
}
