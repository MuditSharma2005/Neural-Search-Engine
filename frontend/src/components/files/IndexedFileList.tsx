import type { IndexedDocument, IndexingStatus } from "../../types/files";

interface IndexedFileListProps {
  documents: IndexedDocument[];
  isMutating: boolean;
  onOpen?: (filePath: string) => void;
  onReindex: (documentId: string) => void;
  onRemove: (documentId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const STATUS_STYLES: Record<IndexingStatus, { label: string; classes: string }> = {
  indexed: {
    label: "Indexed",
    classes:
      "border-cerulean-500/30 bg-cerulean-500/10 text-cerulean-700 dark:text-cerulean-300",
  },
  indexing: {
    label: "Indexing",
    classes:
      "border-cerulean-400/40 bg-cerulean-500/15 text-cerulean-700 dark:text-cerulean-200",
  },
  pending: {
    label: "Pending",
    classes:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  failed: {
    label: "Failed",
    classes:
      "border-neonrose-500/35 bg-neonrose-500/10 text-neonrose-600 dark:text-neonrose-300",
  },
};

export function IndexedFileList({
  documents,
  isMutating,
  onOpen,
  onReindex,
  onRemove,
}: IndexedFileListProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-jet-800 dark:bg-jet-900/80">
      <div className="hidden md:grid grid-cols-12 gap-4 border-b border-zinc-200 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-zinc-500 dark:border-jet-800 dark:text-zinc-400">
        <div className="col-span-5">File</div>
        <div className="col-span-2">Type</div>
        <div className="col-span-1">Size</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-2 text-right">Actions</div>
      </div>

      <ul className="divide-y divide-zinc-200 dark:divide-jet-800">
        {documents.map((doc) => {
          const statusStyle = STATUS_STYLES[doc.indexingStatus];
          return (
            <li
              key={doc.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center px-4 py-3.5 text-sm"
            >
              <div className="md:col-span-5 min-w-0">
                <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {doc.fileName}
                </p>
                <p className="text-xs font-mono text-zinc-400 dark:text-zinc-500 truncate">
                  {doc.filePath}
                </p>
                {doc.errorMessage ? (
                  <p className="mt-1 text-xs text-neonrose-600 dark:text-neonrose-400">
                    {doc.errorMessage}
                  </p>
                ) : null}
              </div>

              <div className="md:col-span-2 flex items-center gap-2">
                <span className="inline-flex rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs uppercase text-zinc-700 dark:bg-jet-850 dark:text-zinc-300">
                  {doc.fileType}
                </span>
              </div>

              <div className="md:col-span-1 text-xs text-zinc-500 dark:text-zinc-400">
                {formatBytes(doc.fileSize)}
              </div>

              <div className="md:col-span-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyle.classes}`}
                >
                  {statusStyle.label}
                </span>
              </div>

              <div className="md:col-span-2 flex items-center md:justify-end gap-1.5">
                {onOpen ? (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => onOpen(doc.filePath)}
                    className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 disabled:opacity-50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
                  >
                    Open
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => onReindex(doc.id)}
                  className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 disabled:opacity-50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
                >
                  Reindex
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => onRemove(doc.id)}
                  className="rounded-md border border-neonrose-500/35 px-2.5 py-1 text-xs font-medium text-neonrose-600 transition hover:bg-neonrose-500/10 disabled:opacity-50 dark:text-neonrose-300 dark:hover:bg-neonrose-500/15 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
