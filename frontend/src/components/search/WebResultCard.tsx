import type { MouseEvent } from "react";
import type { WebSearchResult } from "../../types/search";
import { isTauriDesktop, openExternalUrlInBrowser } from "../../utils/tauriBridge";

interface WebResultCardProps {
  result: WebSearchResult;
  onOpenInApp?: (url: string, title: string) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function WebResultCard({ result, onOpenInApp }: WebResultCardProps) {
  const safeHref = isSafeHttpUrl(result.url) ? result.url : null;
  const isDesktop = isTauriDesktop();

  const handleOpenInApp = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!safeHref) {
      event.preventDefault();
      return;
    }
    // Only intercept primary link clicks inside the Tauri desktop app, where the native child
    // webview can display external websites regardless of X-Frame-Options headers.
    if (isDesktop && onOpenInApp) {
      event.preventDefault();
      onOpenInApp(safeHref, result.title);
    }
  };

  return (
    <article className="group rounded-xl border border-zinc-200/90 bg-white p-4 transition-colors hover:border-cerulean-500/45 dark:border-jet-800 dark:bg-jet-900/80 dark:hover:border-cerulean-400/50">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center rounded border border-cerulean-500/30 bg-cerulean-500/10 px-1.5 py-0.5 text-[11px] font-medium text-cerulean-700 dark:border-cerulean-400/30 dark:text-cerulean-300">
            Web
          </span>
          <span className="truncate">{result.domain}</span>
          {result.engine ? (
            <span className="text-zinc-400 dark:text-zinc-500">· {result.engine}</span>
          ) : null}
        </div>

        {safeHref ? (
          <div className="flex items-center gap-2">
            {!isDesktop && onOpenInApp ? (
              <button
                type="button"
                onClick={() => onOpenInApp(safeHref, result.title)}
                aria-label={`Preview ${result.title} inside app`}
                title="Open embedded iframe preview (sites blocking framing may require New tab)"
                className="text-[11px] text-zinc-400 transition-colors hover:text-cerulean-600 dark:text-zinc-500 dark:hover:text-cerulean-400 cursor-pointer"
              >
                Preview
              </button>
            ) : null}
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                if (isDesktop) {
                  event.preventDefault();
                  void openExternalUrlInBrowser(safeHref);
                }
              }}
              aria-label={`Open ${result.title} in new tab`}
              title="Open in new tab"
              className="text-[11px] text-zinc-400 transition-colors hover:text-neonrose-600 dark:text-zinc-500 dark:hover:text-neonrose-400"
            >
              New tab ↗
            </a>
          </div>
        ) : null}
      </div>

      <h3 className="mt-1.5 text-base font-medium leading-snug">
        {safeHref ? (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenInApp}
            className="text-jet-950 transition-colors group-hover:text-cerulean-600 focus-visible:outline-none focus-visible:underline dark:text-zinc-100 dark:group-hover:text-cerulean-300"
          >
            {result.title}
          </a>
        ) : (
          <span className="text-zinc-700 dark:text-zinc-300">
            {result.title}{" "}
            <span className="text-xs font-normal text-neonrose-600 dark:text-neonrose-400">
              (Unsafe URL blocked)
            </span>
          </span>
        )}
      </h3>

      {safeHref ? (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleOpenInApp}
          className="mt-1 block text-xs text-cerulean-700/80 hover:text-cerulean-600 dark:text-cerulean-400/75 dark:hover:text-cerulean-300 truncate"
        >
          {result.url}
        </a>
      ) : (
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500 truncate">{result.url}</p>
      )}

      {result.snippet ? (
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          {result.snippet}
        </p>
      ) : null}
    </article>
  );
}
