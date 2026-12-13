import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent } from "react";
import { useAutocomplete } from "../../hooks/useAutocomplete";
import type { AutocompleteSuggestion, RecentSearchItem, SearchMode } from "../../types/search";
import { SearchAutocompleteDropdown } from "./SearchAutocompleteDropdown";
import { SearchModeSelector } from "./SearchModeSelector";

interface SearchBarProps {
  query: string;
  mode: SearchMode;
  onQueryChange: (nextQuery: string) => void;
  onModeChange: (nextMode: SearchMode) => void;
  onSubmit: (submittedQuery: string, submittedMode: SearchMode) => void;
  suggestions?: RecentSearchItem[];
  autocompleteEnabled?: boolean;
  historyEnabled?: boolean;
  onDeleteSuggestionHistory?: (historyId: string) => Promise<void> | void;
  variant?: "hero" | "compact";
  placeholder?: string;
  autoFocus?: boolean;
  isLoading?: boolean;
}

export function SearchBar({
  query,
  mode,
  onQueryChange,
  onModeChange,
  onSubmit,
  suggestions = [],
  autocompleteEnabled = true,
  historyEnabled = true,
  onDeleteSuggestionHistory,
  variant = "hero",
  placeholder = "Search the web or your personal documents...",
  autoFocus = false,
  isLoading = false,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dropdownId = useId();

  const autocomplete = useAutocomplete({
    query,
    mode,
    historyItems: suggestions,
    enabled: autocompleteEnabled,
    historyEnabled,
    debounceMs: 300,
    minLength: 2,
    limit: 8,
  });

  useEffect(() => {
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const closeAutocomplete = autocomplete.close;

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeAutocomplete();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [closeAutocomplete]);

  const handleSelectSuggestion = (item: AutocompleteSuggestion) => {
    autocomplete.close();
    onQueryChange(item.text);
    onSubmit(item.text, mode);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (autocomplete.isOpen && autocomplete.activeIndex >= 0) {
      const highlighted = autocomplete.suggestions[autocomplete.activeIndex];
      if (highlighted) {
        handleSelectSuggestion(highlighted);
        return;
      }
    }

    if (!query.trim()) {
      inputRef.current?.focus();
      return;
    }
    autocomplete.close();
    onSubmit(query.trim(), mode);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (autocomplete.isOpen || (autocompleteEnabled && query.trim().length >= 2)) {
        event.preventDefault();
        autocomplete.moveNext();
      }
      return;
    }

    if (event.key === "ArrowUp") {
      if (autocomplete.isOpen || (autocompleteEnabled && query.trim().length >= 2)) {
        event.preventDefault();
        autocomplete.movePrev();
      }
      return;
    }

    if (event.key === "Escape") {
      if (autocomplete.isOpen) {
        event.preventDefault();
        autocomplete.close();
        return;
      }
      if (query) {
        event.preventDefault();
        onQueryChange("");
      }
    }
  };

  const isHero = variant === "hero";
  const showDropdown = autocomplete.isOpen;
  const activeOptionId =
    showDropdown && autocomplete.activeIndex >= 0
      ? `${dropdownId}-option-${autocomplete.activeIndex}`
      : undefined;

  return (
    <form onSubmit={handleSubmit} role="search" className="w-full space-y-3">
      <div ref={containerRef} className="relative">
        <div
          className={`flex items-center gap-2 rounded-xl border border-zinc-200 bg-white transition-all focus-within:border-cerulean-500 focus-within:ring-2 focus-within:ring-cerulean-500/25 dark:border-jet-800 dark:bg-jet-900/90 dark:focus-within:border-cerulean-400 dark:focus-within:shadow-[0_0_24px_-6px_rgba(0,163,224,0.45)] ${
            isHero ? "px-3.5 py-2.5 shadow-sm" : "px-3 py-1.5"
          }`}
        >
          <svg
            className="h-4 w-4 shrink-0 text-cerulean-600 dark:text-cerulean-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
          </svg>

          <input
            ref={inputRef}
            type="search"
            value={query}
            onFocus={() => autocomplete.open()}
            onChange={(event) => {
              onQueryChange(event.target.value);
              autocomplete.open();
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder}
            autoFocus={autoFocus}
            aria-label="Search query"
            aria-expanded={showDropdown}
            aria-controls={showDropdown ? dropdownId : undefined}
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            autoComplete="off"
            className={`w-full bg-transparent text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500 ${
              isHero ? "text-base" : "text-sm"
            }`}
          />

          {query ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                autocomplete.close();
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-mono text-zinc-400 dark:border-jet-700 dark:bg-jet-850 dark:text-zinc-500"
            >
              /
            </kbd>
          )}

          {/* Keep submit active even while a prior search is in flight so user is never blocked */}
          <button
            type="submit"
            className={`shrink-0 rounded-lg bg-gradient-to-r from-cerulean-600 to-neonrose-500 font-medium text-white shadow-[0_4px_16px_-4px_rgba(0,163,224,0.45)] transition hover:from-cerulean-500 hover:to-neonrose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neonrose-400/70 cursor-pointer ${
              isHero ? "px-4 py-2 text-sm" : "px-3.5 py-1.5 text-xs sm:text-sm"
            }`}
          >
            {isLoading ? "Searching..." : "Search"}
          </button>
        </div>

        {showDropdown ? (
          <SearchAutocompleteDropdown
            id={dropdownId}
            query={query}
            suggestions={autocomplete.suggestions}
            activeIndex={autocomplete.activeIndex}
            isLoading={autocomplete.isLoading}
            webSourceStatus={autocomplete.webSourceStatus}
            onSelect={handleSelectSuggestion}
            onHoverIndex={autocomplete.setActiveIndex}
            onDeleteHistory={
              onDeleteSuggestionHistory
                ? (historyId) => {
                    autocomplete.markHistoryRemoved(historyId);
                    void onDeleteSuggestionHistory(historyId);
                  }
                : undefined
            }
          />
        ) : null}
      </div>

      {isHero ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SearchModeSelector value={mode} onChange={onModeChange} />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            <kbd className="font-mono">Enter</kbd> to search · <kbd className="font-mono">Esc</kbd> to clear
          </span>
        </div>
      ) : null}
    </form>
  );
}
