import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../services/apiClient";
import { filesService } from "../services/filesService";
import type { IndexedFilesSummary, IndexingBatchSummary } from "../types/files";

export interface UseIndexedFilesState {
  summary: IndexedFilesSummary | null;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  actionFeedback: string | null;
  lastBatch: IndexingBatchSummary | null;
  isEndpointUnavailable: boolean;
  refresh: () => Promise<void>;
  uploadFiles: (files: File[]) => Promise<void>;
  addFilePaths: (filePaths: string[]) => Promise<void>;
  addFolderPath: (folderPath: string) => Promise<void>;
  reindexFile: (documentId: string) => Promise<void>;
  reindexAll: () => Promise<void>;
  removeFile: (documentId: string) => Promise<void>;
}

function formatBatchSummary(batch: IndexingBatchSummary): string {
  const parts = [`Indexed: ${batch.indexed}`];
  if (batch.unchanged > 0) parts.push(`Unchanged: ${batch.unchanged}`);
  if (batch.duplicates > 0) parts.push(`Duplicates: ${batch.duplicates}`);
  if (batch.failed > 0) parts.push(`Failed: ${batch.failed}`);
  return parts.join(" · ");
}

export function useIndexedFiles(): UseIndexedFilesState {
  const [summary, setSummary] = useState<IndexedFilesSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [lastBatch, setLastBatch] = useState<IndexingBatchSummary | null>(null);
  const [isEndpointUnavailable, setIsEndpointUnavailable] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsEndpointUnavailable(false);
    try {
      const data = await filesService.listFiles();
      setSummary(data);
    } catch (err) {
      if (err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 501)) {
        setIsEndpointUnavailable(true);
      }
      setError(err instanceof Error ? err.message : "Failed to load indexed files.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runBatchMutation = useCallback(
    async (task: () => Promise<IndexingBatchSummary>) => {
      setIsMutating(true);
      setError(null);
      setActionFeedback(null);
      setLastBatch(null);
      try {
        const batch = await task();
        setLastBatch(batch);
        setActionFeedback(formatBatchSummary(batch));
        await refresh();
      } catch (err) {
        if (err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 501)) {
          setIsEndpointUnavailable(true);
        }
        setError(err instanceof Error ? err.message : "Operation failed.");
      } finally {
        setIsMutating(false);
      }
    },
    [refresh]
  );

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      await runBatchMutation(() => filesService.uploadFiles(files));
    },
    [runBatchMutation]
  );

  const addFilePaths = useCallback(
    async (filePaths: string[]) => {
      if (filePaths.length === 0) return;
      await runBatchMutation(() => filesService.addFilePaths(filePaths));
    },
    [runBatchMutation]
  );

  const addFolderPath = useCallback(
    async (folderPath: string) => {
      if (!folderPath.trim()) return;
      await runBatchMutation(() => filesService.addFolderPath(folderPath));
    },
    [runBatchMutation]
  );

  const reindexFile = useCallback(
    async (documentId: string) => {
      await runBatchMutation(() => filesService.reindexFile(documentId));
    },
    [runBatchMutation]
  );

  const reindexAll = useCallback(async () => {
    await runBatchMutation(() => filesService.reindexAll());
  }, [runBatchMutation]);

  const removeFile = useCallback(
    async (documentId: string) => {
      setIsMutating(true);
      setError(null);
      setActionFeedback(null);
      setLastBatch(null);
      try {
        await filesService.removeFile(documentId);
        setActionFeedback("Document removed from local index.");
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to remove document.");
      } finally {
        setIsMutating(false);
      }
    },
    [refresh]
  );

  return {
    summary,
    isLoading,
    isMutating,
    error,
    actionFeedback,
    lastBatch,
    isEndpointUnavailable,
    refresh,
    uploadFiles,
    addFilePaths,
    addFolderPath,
    reindexFile,
    reindexAll,
    removeFile,
  };
}
