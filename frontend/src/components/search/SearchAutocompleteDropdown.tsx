import type { AutocompleteCategory, AutocompleteSuggestion } from "../../types/search";

interface SearchAutocompleteDropdownProps {
  id: string;
  query: string;
  suggestions: AutocompleteSuggestion[];
  activeIndex: number;
  isLoading: boolean;
  webSourceStatus: "ok" | "unavailable" | "disabled";
  onSelect: (suggestion: AutocompleteSuggestion) => void;
  onHoverIndex: (index: number) => void;
  onDeleteHistory?: (historyId: string) => void;
}

function SuggestionIcon({ category }: { category: AutocompleteCategory }) {
  if (category === "history") {
    return (
      <svg
        className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5v4.75l3 1.75" />
      </svg>
    );
  }

  if (category === "personal") {
    return (
      <svg
        className="h-4 w-4 shrink-0 text-neonrose-600 dark:text-neonrose-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M7 3.75h6.5L18.25 8.5v11.75a1 1 0 01-1 1H7a1 1 0 01-1-1V4.75a1 1 0 011-1z"
        />
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 3.75V8.5h4.75" />
      </svg>
    );
  }

  return (
    <svg
      className="h-4 w-4 shrink-0 text-cerulean-600 dark:text-cerulean-400"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path strokeLinecap="round" d="M19.5 19.5l-3.4-3.4" />
    </svg>
  );
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const cleaned = query.trim();
  if (!cleaned) {
    return <span>{text}</span>;
  }

  const lowerText = text.toLowerCase();
  const lowerQuery = cleaned.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerQuery);

  if (matchIdx === -1) {
    return <span>{text}</span>;
  }

  const before = text.slice(0, matchIdx);
  const matched = text.slice(matchIdx, matchIdx + cleaned.length);
  const after = text.slice(matchIdx + cleaned.length);

  return (
    <span>
      {before}
      <span className="font-semibold text-cerulean-700 dark:text-cerulean-300">{matched}</span>
      {after}
    </span>
  );
}

export function SearchAutocompleteDropdown({
  id,
  query,
  suggestions,
  activeIndex,
  isLoading,
  webSourceStatus,
  onSelect,
  onHoverIndex,
  onDeleteHistory,
}: SearchAutocompleteDropdownProps) {
  if (suggestions.length === 0 && !isLoading) {
    return null;
  }

  return (
    <div
      id={id}
      className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-jet-800 dark:bg-jet-900 dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.85)]"
    >
      {suggestions.length > 0 ? (
        <ul
          role="listbox"
          aria-label="Search suggestions"
          className="max-h-80 overflow-y-auto divide-y divide-zinc-100 dark:divide-jet-800/70"
        >
          {suggestions.map((item, index) => {
            const isActive = index === activeIndex;
            const categoryBadgeClasses =
              item.category === "history"
                ? "border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-jet-700 dark:bg-jet-850 dark:text-zinc-300"
                : item.category === "personal"
                  ? "border-neonrose-500/30 bg-neonrose-500/10 text-neonrose-600 dark:text-neonrose-300"
                  : "border-cerulean-500/30 bg-cerulean-500/10 text-cerulean-700 dark:text-cerulean-300";

            const badgeLabel =
              item.category === "history"
                ? "History"
                : item.category === "personal"
                  ? item.fileType
                    ? item.fileType.toUpperCase()
                    : "Personal"
                  : "Web";

            return (
              <li
                key={item.id}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => onHoverIndex(index)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm transition-colors ${
                  isActive
                    ? "bg-cerulean-500/10 dark:bg-jet-850"
                    : "hover:bg-zinc-50 dark:hover:bg-jet-850/70"
                }`}
              >
                <button
                  type="button"
                  onMouseDown={(event) => {
                    // Prevent input blur from firing before click selection runs.
                    event.preventDefault();
                  }}
                  onClick={() => onSelect(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer focus:outline-none"
                >
                  <SuggestionIcon category={item.category} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-jet-950 dark:text-zinc-100">
                      <HighlightMatch text={item.text} query={query} />
                    </p>
                    {item.subLabel ? (
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {item.subLabel}
                      </p>
                    ) : null}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${categoryBadgeClasses}`}
                  >
                    {badgeLabel}
                  </span>

                  {item.category === "history" && item.historyId && onDeleteHistory ? (
                    <button
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeleteHistory(item.historyId!);
                      }}
                      aria-label={`Remove "${item.text}" from search history`}
                      title="Remove from history"
                      className="rounded px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-neonrose-500/10 hover:text-neonrose-600 dark:text-zinc-500 dark:hover:text-neonrose-400 cursor-pointer"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-3.5 py-1.5 text-[11px] text-zinc-500 dark:border-jet-800 dark:bg-jet-950/70 dark:text-zinc-400">
        <span>
          {isLoading
            ? "Updating suggestions..."
            : webSourceStatus === "unavailable"
              ? "Web suggestions offline — showing local matches"
              : webSourceStatus === "disabled"
                ? "Local suggestions only"
                : "↑↓ navigate · Enter search · Esc close"}
        </span>
      </div>
    </div>
  );
}
