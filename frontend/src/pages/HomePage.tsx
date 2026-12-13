import { useState } from "react";
import { Logo } from "../components/common/Logo";
import { SearchBar } from "../components/search/SearchBar";
import { useRouter } from "../context/RouterContext";
import type { RecentSearchItem, SearchMode } from "../types/search";

interface HomePageProps {
  historyEnabled: boolean;
  autocompleteEnabled?: boolean;
  recentSearches: RecentSearchItem[];
  onSubmitSearch: (query: string, mode: SearchMode) => Promise<void>;
  onDeleteRecentSearch: (id: string) => Promise<void>;
}

export function HomePage({
  historyEnabled,
  autocompleteEnabled = true,
  recentSearches,
  onSubmitSearch,
  onDeleteRecentSearch,
}: HomePageProps) {
  const appName = import.meta.env.VITE_APP_NAME?.trim() || "Neural Search";
  const { navigate } = useRouter();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<SearchMode>("all");

  const handleSearch = (submittedQuery: string, submittedMode: SearchMode) => {
    void onSubmitSearch(submittedQuery, submittedMode);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center pt-6 sm:pt-14 pb-8">
      <div className="flex flex-col items-center text-center">
        <Logo size="lg" />
        <h1 className="mt-4 bg-gradient-to-r from-jet-950 via-cerulean-700 to-neonrose-600 bg-clip-text text-3xl sm:text-4xl font-semibold tracking-tight text-transparent dark:from-white dark:via-cerulean-300 dark:to-neonrose-400">
          {appName}
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
          Your personal files stay on your device. Web queries route only through your
          configured search provider.
        </p>
      </div>

      <div className="mt-8 w-full">
        <SearchBar
          query={query}
          mode={mode}
          onQueryChange={setQuery}
          onModeChange={setMode}
          onSubmit={handleSearch}
          suggestions={historyEnabled ? recentSearches : []}
          autocompleteEnabled={autocompleteEnabled}
          historyEnabled={historyEnabled}
          onDeleteSuggestionHistory={onDeleteRecentSearch}
          variant="hero"
          autoFocus
        />
      </div>

      <section aria-labelledby="recent-searches-heading" className="mt-10 w-full">
        <div className="flex items-center justify-between border-b border-zinc-200/80 pb-2 dark:border-jet-800">
          <h2
            id="recent-searches-heading"
            className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
          >
            Recent Searches
          </h2>
          <button
            type="button"
            onClick={() => navigate("/files")}
            className="text-xs font-medium text-cerulean-700 hover:text-neonrose-600 hover:underline dark:text-cerulean-400 dark:hover:text-neonrose-400 cursor-pointer"
          >
            Manage indexed files →
          </button>
        </div>

        {!historyEnabled ? (
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            Search history is disabled in Settings.
          </p>
        ) : recentSearches.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            No recent searches yet. Try searching the web, your files, or both.
          </p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {recentSearches.map((item) => (
              <li
                key={item.id}
                className="inline-flex items-center rounded-lg border border-zinc-200 bg-white text-xs text-zinc-700 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-200"
              >
                <button
                  type="button"
                  onClick={() => void onSubmitSearch(item.query, item.mode)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 hover:text-cerulean-700 dark:hover:text-cerulean-300 cursor-pointer"
                >
                  <span className="font-medium">{item.query}</span>
                  <span className="rounded bg-zinc-100 px-1 py-0.5 text-[10px] uppercase text-zinc-500 dark:bg-jet-800 dark:text-cerulean-300">
                    {item.mode}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteRecentSearch(item.id)}
                  aria-label={`Remove "${item.query}" from recent searches`}
                  className="border-l border-zinc-200 px-2 py-1.5 text-zinc-400 hover:text-neonrose-600 dark:border-jet-800 dark:hover:text-neonrose-400 cursor-pointer"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
