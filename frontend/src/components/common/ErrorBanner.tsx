interface ErrorBannerProps {
  title: string;
  message: string;
  hint?: string;
  tone?: "error" | "info";
  onRetry?: () => void;
}

export function ErrorBanner({
  title,
  message,
  hint,
  tone = "error",
  onRetry,
}: ErrorBannerProps) {
  const isInfo = tone === "info";
  const containerClasses = isInfo
    ? "border-cerulean-500/30 bg-cerulean-500/10 text-cerulean-900 dark:text-cerulean-200"
    : "border-neonrose-500/35 bg-neonrose-500/10 text-neonrose-900 dark:text-neonrose-200";

  return (
    <div
      role={isInfo ? "status" : "alert"}
      className={`rounded-xl border px-4 py-3.5 text-sm ${containerClasses}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-medium">{title}</p>
          <p className="mt-0.5 text-xs sm:text-sm opacity-90 break-words">{message}</p>
          {hint ? <p className="mt-1 text-xs opacity-75">{hint}</p> : null}
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="self-start sm:self-center shrink-0 rounded-lg border border-current/25 px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer"
          >
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}
