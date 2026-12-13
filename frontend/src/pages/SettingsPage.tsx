import { useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { HealthDiagnostics } from "../components/settings/HealthDiagnostics";
import { SettingsRow, SettingsSection } from "../components/settings/SettingsSection";
import { useRouter } from "../context/RouterContext";
import { useTheme } from "../context/ThemeContext";
import type { UseAppSettingsState } from "../hooks/useAppSettings";
import type { UseHealthCheckState } from "../hooks/useHealthCheck";
import type { RecentSearchItem } from "../types/search";
import type { SafeSearchLevel, ThemePreference } from "../types/settings";

interface SettingsPageProps {
  healthState: UseHealthCheckState;
  appSettings: UseAppSettingsState;
  recentSearches: RecentSearchItem[];
  onDeleteRecentSearch: (id: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

export function SettingsPage({
  healthState,
  appSettings,
  recentSearches,
  onDeleteRecentSearch,
  onClearHistory,
}: SettingsPageProps) {
  const { navigate } = useRouter();
  const { preference, setPreference } = useTheme();
  const {
    settings,
    isSaving,
    statusMessage,
    errorMessage,
    saveSettings,
    clearLocalIndex,
  } = appSettings;

  const [historyEnabled, setHistoryEnabled] = useState(settings.historyEnabled);
  const [autocompleteEnabled, setAutocompleteEnabled] = useState(settings.autocompleteEnabled);
  const [webAutocompleteEnabled, setWebAutocompleteEnabled] = useState(
    settings.webAutocompleteEnabled
  );
  const [personalAutocompleteEnabled, setPersonalAutocompleteEnabled] = useState(
    settings.personalAutocompleteEnabled
  );
  const [autocompleteBackend, setAutocompleteBackend] = useState(settings.autocompleteBackend);
  const [searxngUrl, setSearxngUrl] = useState(settings.searxngUrl);
  const [safeSearch, setSafeSearch] = useState<SafeSearchLevel>(settings.safeSearch);
  const [requestTimeoutMs, setRequestTimeoutMs] = useState<number>(settings.requestTimeoutMs);
  const [confirmClearIndexOpen, setConfirmClearIndexOpen] = useState(false);
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false);

  useEffect(() => {
    setHistoryEnabled(settings.historyEnabled);
    setAutocompleteEnabled(settings.autocompleteEnabled);
    setWebAutocompleteEnabled(settings.webAutocompleteEnabled);
    setPersonalAutocompleteEnabled(settings.personalAutocompleteEnabled);
    setAutocompleteBackend(settings.autocompleteBackend);
    setSearxngUrl(settings.searxngUrl);
    setSafeSearch(settings.safeSearch);
    setRequestTimeoutMs(settings.requestTimeoutMs);
  }, [settings]);

  const handleSaveProvider = (event: FormEvent) => {
    event.preventDefault();
    const clampedTimeout = Math.min(60000, Math.max(500, Number(requestTimeoutMs) || 5000));
    void saveSettings({
      ...settings,
      historyEnabled,
      autocompleteEnabled,
      webAutocompleteEnabled,
      personalAutocompleteEnabled,
      autocompleteBackend,
      searxngUrl: searxngUrl.trim() || "http://127.0.0.1:8080",
      safeSearch,
      requestTimeoutMs: clampedTimeout,
      theme: preference,
    });
  };

  const handleToggleHistory = () => {
    const next = !historyEnabled;
    setHistoryEnabled(next);
    void saveSettings({
      ...settings,
      historyEnabled: next,
      autocompleteEnabled,
      webAutocompleteEnabled,
      personalAutocompleteEnabled,
      autocompleteBackend,
      searxngUrl,
      safeSearch,
      requestTimeoutMs,
      theme: preference,
    });
  };

  const handleToggleAutocompleteSetting = (
    field: "autocompleteEnabled" | "webAutocompleteEnabled" | "personalAutocompleteEnabled"
  ) => {
    const nextAutocomplete =
      field === "autocompleteEnabled" ? !autocompleteEnabled : autocompleteEnabled;
    const nextWeb =
      field === "webAutocompleteEnabled" ? !webAutocompleteEnabled : webAutocompleteEnabled;
    const nextPersonal =
      field === "personalAutocompleteEnabled"
        ? !personalAutocompleteEnabled
        : personalAutocompleteEnabled;

    setAutocompleteEnabled(nextAutocomplete);
    setWebAutocompleteEnabled(nextWeb);
    setPersonalAutocompleteEnabled(nextPersonal);
    void saveSettings({
      ...settings,
      historyEnabled,
      autocompleteEnabled: nextAutocomplete,
      webAutocompleteEnabled: nextWeb,
      personalAutocompleteEnabled: nextPersonal,
      autocompleteBackend,
      searxngUrl,
      safeSearch,
      requestTimeoutMs,
      theme: preference,
    });
  };

  const handleThemeSelect = (nextTheme: ThemePreference) => {
    setPreference(nextTheme);
    void saveSettings({
      ...settings,
      historyEnabled,
      searxngUrl,
      safeSearch,
      requestTimeoutMs,
      theme: nextTheme,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Settings &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Control local history, search provider configuration, index storage, and theme.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/privacy")}
          className="self-start sm:self-center rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
        >
          View Privacy Policy &amp; Data Flow
        </button>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="rounded-xl border border-cerulean-500/30 bg-cerulean-500/10 px-4 py-3 text-sm text-cerulean-900 dark:text-cerulean-200"
        >
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <ErrorBanner title="Settings Notice" message={errorMessage} tone="info" />
      ) : null}

      <SettingsSection
        title="Appearance"
        description="Choose how Neural Search looks on this device."
      >
        <SettingsRow
          label="Theme"
          description="Switch between light, dark, or system-matched appearance."
        >
          <div
            role="radiogroup"
            aria-label="Theme preference"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-jet-800 dark:bg-jet-950"
          >
            {THEME_OPTIONS.map((option) => {
              const selected = preference === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleThemeSelect(option.id)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    selected
                      ? "border-cerulean-500/30 bg-white text-jet-950 shadow-xs dark:border-cerulean-400/40 dark:bg-gradient-to-r dark:from-cerulean-600/30 dark:to-neonrose-500/25 dark:text-white"
                      : "border-transparent text-zinc-600 hover:text-jet-950 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title="Search History"
        description="Recent searches are stored strictly locally and never sent to analytics."
      >
        <SettingsRow
          label="Save recent searches locally"
          description="When disabled, new searches will not be recorded locally."
        >
          <button
            type="button"
            role="switch"
            aria-checked={historyEnabled}
            aria-label="Toggle local search history"
            onClick={handleToggleHistory}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
              historyEnabled
                ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500"
                : "bg-zinc-300 dark:bg-jet-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                historyEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </SettingsRow>

        <SettingsRow
          label="Clear all search history"
          description={`Currently storing ${recentSearches.length} recent search${
            recentSearches.length === 1 ? "" : "es"
          } locally.`}
        >
          <button
            type="button"
            disabled={recentSearches.length === 0}
            onClick={() => setConfirmClearHistoryOpen(true)}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Clear History
          </button>
        </SettingsRow>

        {recentSearches.length > 0 ? (
          <div className="px-5 py-4 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Saved Queries
            </p>
            <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
              {recentSearches.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-zinc-800 dark:text-zinc-200">
                      {item.query}
                    </span>
                    <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] uppercase text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                      {item.mode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteRecentSearch(item.id)}
                    aria-label={`Delete history item "${item.query}"`}
                    className="shrink-0 rounded px-2 py-1 text-xs text-neonrose-600 hover:bg-neonrose-500/10 dark:text-neonrose-400 dark:hover:bg-neonrose-500/15 cursor-pointer"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </SettingsSection>

      <form onSubmit={handleSaveProvider}>
        <SettingsSection
          title="Web Search Provider (SearXNG)"
          description="Configure the metasearch instance used for public web queries."
        >
          <SettingsRow
            label="SearXNG instance URL"
            description="Only web search queries are sent here. Personal documents are never transmitted."
          >
            <input
              type="url"
              value={searxngUrl}
              onChange={(event) => setSearxngUrl(event.target.value)}
              placeholder="http://127.0.0.1:8080"
              aria-label="SearXNG instance URL"
              className="w-full sm:w-72 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-jet-950 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-100"
            />
          </SettingsRow>

          <SettingsRow
            label="Safe search filter"
            description="Forwarded to the configured SearXNG provider for web results."
          >
            <select
              value={safeSearch}
              onChange={(event) => setSafeSearch(event.target.value as SafeSearchLevel)}
              aria-label="Safe search filter"
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-jet-950 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-100"
            >
              <option value="off">Off</option>
              <option value="moderate">Moderate</option>
              <option value="strict">Strict</option>
            </select>
          </SettingsRow>

          <SettingsRow
            label="Request timeout (ms)"
            description="Maximum time to wait for SearXNG before timing out (500–60000 ms)."
          >
            <input
              type="number"
              min={500}
              max={60000}
              step={500}
              value={requestTimeoutMs}
              onChange={(event) => setRequestTimeoutMs(Number(event.target.value))}
              aria-label="Request timeout in milliseconds"
              className="w-32 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-jet-950 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-100"
            />
          </SettingsRow>

          <SettingsRow
            label="Web autocomplete backend"
            description="SearXNG autocompleter source used for public query suggestions."
          >
            <select
              value={autocompleteBackend}
              onChange={(event) => setAutocompleteBackend(event.target.value)}
              aria-label="Web autocomplete backend"
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-jet-950 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-100"
            >
              <option value="">SearXNG Default</option>
              <option value="google">Google</option>
              <option value="duckduckgo">DuckDuckGo</option>
              <option value="brave">Brave</option>
              <option value="wikipedia">Wikipedia</option>
              <option value="bing">Bing</option>
            </select>
          </SettingsRow>

          <div className="flex justify-end px-5 py-3.5 bg-zinc-50/70 dark:bg-jet-950/60">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-gradient-to-r from-cerulean-600 to-neonrose-500 px-4 py-1.5 text-xs sm:text-sm font-medium text-white shadow-[0_4px_14px_-4px_rgba(0,163,224,0.45)] transition hover:from-cerulean-500 hover:to-neonrose-400 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? "Saving..." : "Save Provider Settings"}
            </button>
          </div>
        </SettingsSection>
      </form>

      <SettingsSection
        title="Autocomplete & Suggestions"
        description="Control debounced query suggestions and keep external web autocomplete optional."
      >
        <SettingsRow
          label="Enable search autocomplete"
          description="Show live suggestions after typing at least 2 characters."
        >
          <button
            type="button"
            role="switch"
            aria-checked={autocompleteEnabled}
            aria-label="Toggle search autocomplete"
            onClick={() => handleToggleAutocompleteSetting("autocompleteEnabled")}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
              autocompleteEnabled
                ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500"
                : "bg-zinc-300 dark:bg-jet-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                autocompleteEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </SettingsRow>

        <SettingsRow
          label="Web query suggestions (SearXNG)"
          description="Sends debounced (300 ms) partial queries to SearXNG /autocompleter. Disable for 100% offline suggestions."
        >
          <button
            type="button"
            role="switch"
            aria-checked={webAutocompleteEnabled}
            aria-label="Toggle web query suggestions"
            onClick={() => handleToggleAutocompleteSetting("webAutocompleteEnabled")}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
              webAutocompleteEnabled
                ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500"
                : "bg-zinc-300 dark:bg-jet-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                webAutocompleteEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </SettingsRow>

        <SettingsRow
          label="Personal file suggestions (Local FTS5)"
          description="Matches local document titles and indexed content phrases without leaving your device."
        >
          <button
            type="button"
            role="switch"
            aria-checked={personalAutocompleteEnabled}
            aria-label="Toggle personal file suggestions"
            onClick={() => handleToggleAutocompleteSetting("personalAutocompleteEnabled")}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
              personalAutocompleteEnabled
                ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500"
                : "bg-zinc-300 dark:bg-jet-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                personalAutocompleteEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title="Local Storage & Diagnostics"
        description="Manage local index storage and verify SQLite FTS5 health."
      >
        <SettingsRow
          label="Clear local document index"
          description="Removes all indexed document metadata and FTS5 text entries from local SQLite storage."
        >
          <button
            type="button"
            onClick={() => setConfirmClearIndexOpen(true)}
            className="rounded-lg border border-neonrose-500/35 px-3 py-1.5 text-xs font-medium text-neonrose-600 transition hover:bg-neonrose-500/10 dark:text-neonrose-300 dark:hover:bg-neonrose-500/15 cursor-pointer"
          >
            Clear Local Index
          </button>
        </SettingsRow>

        <HealthDiagnostics healthState={healthState} />
      </SettingsSection>

      <ConfirmDialog
        open={confirmClearHistoryOpen}
        title="Clear local search history?"
        description="This permanently deletes all saved recent search queries from this device."
        confirmLabel="Clear History"
        onCancel={() => setConfirmClearHistoryOpen(false)}
        onConfirm={() => {
          setConfirmClearHistoryOpen(false);
          void onClearHistory();
        }}
      />

      <ConfirmDialog
        open={confirmClearIndexOpen}
        title="Clear local document index?"
        description="All indexed document records and FTS5 search entries will be deleted. Your original files on disk are not modified."
        confirmLabel="Clear Index"
        onCancel={() => setConfirmClearIndexOpen(false)}
        onConfirm={() => {
          setConfirmClearIndexOpen(false);
          void clearLocalIndex();
        }}
      />
    </div>
  );
}
