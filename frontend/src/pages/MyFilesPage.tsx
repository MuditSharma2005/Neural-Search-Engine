import { useMemo, useState } from "react";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { FileUploadZone } from "../components/files/FileUploadZone";
import { IndexedFileList } from "../components/files/IndexedFileList";
import { useIndexedFiles } from "../hooks/useIndexedFiles";
import type { SupportedFileType } from "../types/files";
import { isTauriDesktop, openIndexedFileInOs } from "../utils/tauriBridge";

const TYPE_FILTERS: { id: "all" | SupportedFileType; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "pdf", label: "PDF" },
  { id: "docx", label: "DOCX" },
  { id: "md", label: "MD" },
  { id: "txt", label: "TXT" },
];

export function MyFilesPage() {
  const {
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
  } = useIndexedFiles();

  const [typeFilter, setTypeFilter] = useState<"all" | SupportedFileType>("all");
  const [nameFilter, setNameFilter] = useState("");
  const [openError, setOpenError] = useState<string | null>(null);
  const isDesktop = isTauriDesktop();

  const handleOpenFile = async (filePath: string) => {
    setOpenError(null);
    try {
      await openIndexedFileInOs(filePath);
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : "Failed to open file.");
    }
  };

  const filteredDocuments = useMemo(() => {
    const docs = summary?.documents ?? [];
    return docs.filter((doc) => {
      const matchesType = typeFilter === "all" || doc.fileType === typeFilter;
      const matchesName =
        !nameFilter.trim() ||
        doc.fileName.toLowerCase().includes(nameFilter.trim().toLowerCase());
      return matchesType && matchesName;
    });
  }, [summary, typeFilter, nameFilter]);

  const failedItems = lastBatch?.results.filter((item) => item.status === "failed") ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            My Files
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Manage locally indexed PDF, TXT, DOCX, and Markdown documents.
            {summary ? ` (${summary.totalCount} total)` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => void reindexAll()}
            disabled={isLoading || isMutating || !summary || summary.totalCount === 0}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 disabled:opacity-50 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
          >
            Reindex All
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isLoading || isMutating}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 disabled:opacity-50 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
          >
            {isLoading ? "Refreshing..." : "Refresh List"}
          </button>
        </div>
      </div>

      <FileUploadZone
        isMutating={isMutating}
        onFilesSelected={uploadFiles}
        onNativeFilePathsSelected={addFilePaths}
        onFolderSubmitted={addFolderPath}
      />

      {openError ? <ErrorBanner title="Cannot Open File" message={openError} tone="info" /> : null}

      {isMutating ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-cerulean-500/30 bg-cerulean-500/10 px-4 py-3 text-sm text-cerulean-900 dark:text-cerulean-200"
        >
          <p className="font-medium">Indexing documents locally...</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cerulean-500/20 dark:bg-jet-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-cerulean-500 to-neonrose-500" />
          </div>
        </div>
      ) : null}

      {actionFeedback ? (
        <div
          role="status"
          className="rounded-xl border border-cerulean-500/30 bg-cerulean-500/10 px-4 py-3 text-sm text-cerulean-900 dark:text-cerulean-200"
        >
          <p className="font-medium">{actionFeedback}</p>
          {failedItems.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 text-xs text-neonrose-600 dark:text-neonrose-300 space-y-0.5">
              {failedItems.map((item) => (
                <li key={item.fileName}>
                  {item.fileName}: {item.error ?? "Failed to index"}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <ErrorBanner
          tone={isEndpointUnavailable ? "info" : "error"}
          title={
            isEndpointUnavailable
              ? "Document Indexing API Not Yet Active"
              : "Unable to Complete File Operation"
          }
          message={error}
          hint="Ensure the FastAPI backend is running."
          onRetry={() => void refresh()}
        />
      ) : null}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TYPE_FILTERS.map((filter) => {
            const active = typeFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setTypeFilter(filter.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500 text-white shadow-xs"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:border-cerulean-500/50 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-300 dark:hover:border-cerulean-400/50"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={nameFilter}
          onChange={(event) => setNameFilter(event.target.value)}
          placeholder="Filter by file name..."
          aria-label="Filter indexed files by name"
          className="w-full sm:w-64 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-jet-950 placeholder:text-zinc-400 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-14 rounded-xl border border-zinc-200 bg-white dark:border-jet-800 dark:bg-jet-900/60 animate-pulse"
            />
          ))}
        </div>
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          title="No indexed documents"
          description={
            summary && summary.documents.length > 0
              ? "No indexed files match the current filter."
              : "Add PDF, TXT, DOCX, or Markdown files above to build your private local index."
          }
        />
      ) : (
        <IndexedFileList
          documents={filteredDocuments}
          isMutating={isMutating}
          onOpen={isDesktop ? (filePath) => void handleOpenFile(filePath) : undefined}
          onReindex={(id) => void reindexFile(id)}
          onRemove={(id) => void removeFile(id)}
        />
      )}
    </div>
  );
}
