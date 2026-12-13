import { useEffect, useState, type KeyboardEvent } from "react";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { PersonalDocumentCard } from "../components/search/PersonalDocumentCard";
import { SearchBar } from "../components/search/SearchBar";
import { SearchResultsSkeleton } from "../components/search/SearchResultsSkeleton";
import { WebResultCard } from "../components/search/WebResultCard";
import { WeatherCard } from "../components/weather/WeatherCard";
import type { InAppViewerState } from "../components/layout/AppShell";
import { useRouter } from "../context/RouterContext";
import { useSearch } from "../hooks/useSearch";
import type { RecentSearchItem, SearchMode } from "../types/search";
import { isTauriDesktop, openIndexedFileInOs } from "../utils/tauriBridge";

interface SearchResultsPageProps {
  recentSearches?: RecentSearchItem[];
  historyEnabled?: boolean;
  autocompleteEnabled?: boolean;
  inAppViewer?: InAppViewerState | null;
  onOpenWebResult?: (url: string, title: string) => void;
  onCloseInAppViewer?: () => void;
  onDeleteRecentSearch?: (id: string) => Promise<void>;
  onSubmitSearch: (query: string, mode: SearchMode) => Promise<void>;
}

const TABS: { id: SearchMode; label: string }[] = [
  { id: "all", label: "All" },
  { id: "web", label: "Web" },
  { id: "personal", label: "Personal" },
];

export function SearchResultsPage({
  recentSearches = [],
  historyEnabled = true,
  autocompleteEnabled = true,
  inAppViewer = null,
  onOpenWebResult,
  onCloseInAppViewer,
  onDeleteRecentSearch,
  onSubmitSearch,
}: SearchResultsPageProps) {
  const { query, mode, navigateToSearch } = useRouter();
  const [draftQuery, setDraftQuery] = useState(query);
  const [openFileError, setOpenFileError] = useState<string | null>(null);
  const { results, isLoading, error, isEndpointUnavailable, executeSearch } = useSearch(
    query,
    mode
  );

  useEffect(() => {
    setDraftQuery(query);
  }, [query]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (currentIndex + 1) % TABS.length
        : (currentIndex - 1 + TABS.length) % TABS.length;
    navigateToSearch(query, TABS[nextIndex].id);
  };

  const handleOpenPersonalFile = async (filePath: string) => {
    setOpenFileError(null);
    try {
      await openIndexedFileInOs(filePath);
    } catch (err) {
      setOpenFileError(
        err instanceof Error
          ? err.message
          : "Opening original files directly requires the Desktop (Tauri) application."
      );
    }
  };

  const webResults = results?.webResults ?? [];
  const personalResults = results?.personalResults ?? [];
  const personalError = results?.sourceErrors?.find((item) => item.source === "personal");
  const webError = results?.sourceErrors?.find((item) => item.source === "web");

  if (inAppViewer && !isTauriDesktop()) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-jet-800 dark:bg-jet-900">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCloseInAppViewer}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1 text-xs sm:text-sm font-medium text-jet-900 hover:border-cerulean-500/50 hover:bg-zinc-50 dark:border-jet-700 dark:text-zinc-100 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Results</span>
            </button>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-jet-950 dark:text-zinc-100 truncate">
                {inAppViewer.title}
              </p>
              <p className="text-[11px] font-mono text-cerulean-700 dark:text-cerulean-400 truncate">
                {inAppViewer.url}
              </p>
            </div>
          </div>

          <a
            href={inAppViewer.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg border border-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700 hover:border-neonrose-500/50 hover:text-neonrose-600 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-neonrose-400/50 dark:hover:text-neonrose-300"
          >
            Open in New Tab ↗
          </a>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          If a website blocks embedded display (X-Frame-Options), use Open in New Tab ↗ or the
          Neural Search desktop app.
        </p>

        <iframe
          title={inAppViewer.title}
          src={inAppViewer.url}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          className="h-[72vh] w-full rounded-xl border border-zinc-200 bg-white dark:border-jet-800"
        />
      </div>
    );
  }

  const showWebSection = mode === "all" || mode === "web";
  const showPersonalSection = mode === "all" || mode === "personal";
  const hasWeatherSection =
    showWebSection &&
    Boolean(results?.weather || results?.weatherPrompt || results?.weatherError);
  const hasAnyContent =
    hasWeatherSection ||
    (showWebSection && (webResults.length > 0 || Boolean(webError))) ||
    (showPersonalSection && (personalResults.length > 0 || Boolean(personalError)));

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <SearchBar
          query={draftQuery}
          mode={mode}
          onQueryChange={setDraftQuery}
          onModeChange={(nextMode) => navigateToSearch(draftQuery || query, nextMode)}
          onSubmit={(submittedQuery, submittedMode) =>
            void onSubmitSearch(submittedQuery, submittedMode)
          }
          suggestions={recentSearches}
          historyEnabled={historyEnabled}
          autocompleteEnabled={autocompleteEnabled}
          onDeleteSuggestionHistory={onDeleteRecentSearch}
          variant="compact"
          isLoading={isLoading}
        />

        <div
          role="tablist"
          aria-label="Result categories"
          className="flex items-center gap-1 border-b border-zinc-200 dark:border-jet-800"
        >
          {TABS.map((tab, index) => {
            const selected = mode === tab.id;
            const count =
              tab.id === "all" && results
                ? results.totalWebResults + results.totalPersonalResults
                : tab.id === "web" && results
                  ? results.totalWebResults
                  : tab.id === "personal" && results
                    ? results.totalPersonalResults
                    : null;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => navigateToSearch(query, tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`relative px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
                  selected
                    ? "text-jet-950 dark:text-white after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-gradient-to-r after:from-cerulean-500 after:to-neonrose-500"
                    : "text-zinc-500 hover:text-jet-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <span>{tab.label}</span>
                {count !== null ? (
                  <span className="ml-1.5 text-xs text-zinc-400 dark:text-zinc-500">
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {openFileError ? (
        <ErrorBanner title="Cannot Open File" message={openFileError} tone="info" />
      ) : null}

      {!query.trim() ? (
        <EmptyState
          title="Enter a search query"
          description="Type keywords above to search the public web, your locally indexed documents, or both."
        />
      ) : isLoading ? (
        <SearchResultsSkeleton mode={mode} />
      ) : error ? (
        <ErrorBanner
          tone={isEndpointUnavailable ? "info" : "error"}
          title={
            isEndpointUnavailable
              ? "Search API Not Yet Active"
              : "Search Request Failed"
          }
          message={error}
          hint={
            mode === "web" || mode === "all"
              ? "Ensure the FastAPI backend and configured SearXNG instance are running."
              : "Verify the FastAPI backend is running and reachable."
          }
          onRetry={() => void executeSearch(query, mode)}
        />
      ) : results && !hasAnyContent ? (
        <EmptyState
          title={`No results for "${results.query}"`}
          description="Try broadening your keywords or switching between All, Web, and Personal tabs."
          actionLabel={mode !== "all" ? "Search All Sources" : undefined}
          onAction={mode !== "all" ? () => navigateToSearch(query, "all") : undefined}
        />
      ) : results ? (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              {results.totalWebResults + results.totalPersonalResults} total result(s) in{" "}
              {results.durationMs} ms
            </span>
            {results.privacyNotice ? (
              <span className="text-zinc-500 dark:text-zinc-400">
                {results.privacyNotice}
              </span>
            ) : null}
          </div>

          {hasWeatherSection ? (
            <WeatherCard
              queryKey={`${query}|${mode}`}
              initialWeather={results.weather}
              initialPrompt={results.weatherPrompt}
              initialError={results.weatherError}
            />
          ) : null}

          {showPersonalSection && (personalResults.length > 0 || personalError) ? (
            <section aria-labelledby="personal-results-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2
                  id="personal-results-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Personal Files ({results.totalPersonalResults})
                </h2>
              </div>

              {personalError ? (
                <ErrorBanner
                  tone="info"
                  title="Personal Document Search Unavailable"
                  message={personalError.message}
                  onRetry={() => void executeSearch(query, mode)}
                />
              ) : (
                <div className="space-y-3">
                  {personalResults.map((item) => (
                    <PersonalDocumentCard
                      key={item.id}
                      result={item}
                      onOpenFile={() => void handleOpenPersonalFile(item.filePath)}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showWebSection && (webResults.length > 0 || webError) ? (
            <section aria-labelledby="web-results-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2
                  id="web-results-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Web Results ({results.totalWebResults})
                </h2>
              </div>

              {webError ? (
                <ErrorBanner
                  tone="info"
                  title="Web Search Unavailable"
                  message={webError.message}
                  hint="Personal results above remain available locally. Check SearXNG connection in Settings."
                  onRetry={() => void executeSearch(query, mode)}
                />
              ) : (
                <div className="space-y-3">
                  {webResults.map((item) => (
                    <WebResultCard
                      key={item.id}
                      result={item}
                      onOpenInApp={onOpenWebResult}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
