import type { SearchMode } from "../../types/search";

interface SearchResultsSkeletonProps {
  mode?: SearchMode;
}

function SkeletonBlock({ label }: { label: string }) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
        {label}
      </p>
      {[1, 2].map((row) => (
        <div
          key={row}
          className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-jet-800 dark:bg-jet-900/60"
        >
          <div className="h-3.5 w-28 rounded bg-zinc-200 dark:bg-jet-800 animate-pulse" />
          <div className="mt-2.5 h-5 w-2/3 rounded bg-zinc-200 dark:bg-jet-800 animate-pulse" />
          <div className="mt-2 h-3.5 w-full rounded bg-zinc-100 dark:bg-jet-850 animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function SearchResultsSkeleton({ mode = "all" }: SearchResultsSkeletonProps) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading search results">
      {mode === "all" || mode === "personal" ? (
        <SkeletonBlock label="Searching Personal Files..." />
      ) : null}
      {mode === "all" || mode === "web" ? (
        <SkeletonBlock label="Searching Public Web..." />
      ) : null}
    </div>
  );
}
