import type { PersonalSearchResult } from "../../types/search";

interface PersonalDocumentCardProps {
  result: PersonalSearchResult;
  onOpenFile?: (documentId: string) => void;
}

export function PersonalDocumentCard({ result, onOpenFile }: PersonalDocumentCardProps) {
  return (
    <article className="rounded-xl border border-zinc-200/90 bg-white p-4 transition-colors hover:border-neonrose-500/45 dark:border-jet-800 dark:bg-jet-900/80 dark:hover:border-neonrose-400/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center rounded border border-neonrose-500/30 bg-neonrose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-neonrose-600 dark:border-neonrose-400/30 dark:text-neonrose-300">
            Personal
          </span>
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] uppercase text-zinc-600 dark:bg-jet-850 dark:text-zinc-300">
            {result.fileType}
          </span>
          {result.modifiedAt ? (
            <span>Updated {new Date(result.modifiedAt).toLocaleDateString()}</span>
          ) : null}
        </div>

        {onOpenFile ? (
          <button
            type="button"
            onClick={() => onOpenFile(result.documentId)}
            className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
          >
            Open file
          </button>
        ) : null}
      </div>

      <h3 className="mt-1.5 text-base font-medium text-jet-950 dark:text-zinc-100">
        {result.fileName}
      </h3>
      <p className="mt-0.5 text-xs font-mono text-zinc-400 dark:text-zinc-500 truncate">
        {result.filePath}
      </p>

      {result.snippet ? (
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          {result.snippet}
        </p>
      ) : null}
    </article>
  );
}
