interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-200 dark:border-jet-800 px-6 py-10 text-center">
      <p className="text-sm font-medium text-jet-950 dark:text-zinc-100">{title}</p>
      <p className="mt-1.5 mx-auto max-w-md text-sm text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 dark:border-jet-700 dark:bg-jet-900 dark:text-zinc-200 dark:hover:border-cerulean-400/50 cursor-pointer"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
