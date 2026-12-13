import { useState } from "react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { SettingsRow, SettingsSection } from "../components/settings/SettingsSection";
import { useRouter } from "../context/RouterContext";

interface PrivacyPageProps {
  searxngUrl: string;
  historyEnabled: boolean;
  recentSearchCount: number;
  onClearHistory: () => Promise<void>;
  onClearLocalIndex: () => Promise<unknown>;
}

export function PrivacyPage({
  searxngUrl,
  historyEnabled,
  recentSearchCount,
  onClearHistory,
  onClearLocalIndex,
}: PrivacyPageProps) {
  const { navigate } = useRouter();
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmClearIndex, setConfirmClearIndex] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Privacy &amp; Data Flow
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Zero advertising trackers, zero third-party analytics, and default query-log redaction.
        </p>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-cerulean-500/30 bg-cerulean-500/10 px-4 py-3 text-sm text-cerulean-900 dark:text-cerulean-200"
        >
          {feedback}
        </div>
      ) : null}

      <SettingsSection
        title="1. What Stays Strictly Local"
        description="Your personal documents and full-text index never leave your device."
      >
        <div className="px-5 py-4 text-sm text-zinc-600 dark:text-zinc-300 space-y-2 leading-relaxed">
          <p>
            Personal files (PDF, DOCX, TXT, and Markdown), extracted document text, SHA-256 hashes,
            and your SQLite FTS5 index remain exclusively on your machine.
          </p>
          <p>
            Personal search queries (<code className="font-mono text-xs">Personal</code> mode) execute
            entirely offline against local SQLite FTS5 without making any external network requests.
          </p>
        </div>
      </SettingsSection>

      <SettingsSection
        title="2. What Is Sent to the Configured Provider"
        description="How public internet search interacts with SearXNG."
      >
        <div className="px-5 py-4 text-sm text-zinc-600 dark:text-zinc-300 space-y-2 leading-relaxed">
          <p>
            When you search in <code className="font-mono text-xs">Web</code> or{" "}
            <code className="font-mono text-xs">All</code> mode, only your query string, page
            number, and safe-search preference are sent to your configured SearXNG instance (
            <code className="font-mono text-xs break-all">{searxngUrl}</code>).
          </p>
          <p>
            <strong>Metasearch &amp; autocomplete notice:</strong> SearXNG acts as a metasearch
            proxy and forwards your web query to its enabled upstream search engines, which may
            process that query under their own policies. When Web Query Suggestions are enabled,
            debounced partial queries (at least 2 characters, ~300 ms debounce) are sent to your
            configured SearXNG <code className="font-mono text-xs">/autocompleter</code> endpoint
            — you can disable this in Settings to keep suggestions strictly local. Personal document
            contents and file paths are never included in SearXNG requests.
          </p>
          <p>
            <strong>Weather data (Open-Meteo):</strong> Weather-specific queries (and explicit
            browser-permitted coordinates if you ask for local weather without naming a city) are
            sent exclusively to <code className="font-mono text-xs">Open-Meteo</code>. Precise
            coordinates are never stored persistently or written to search history, and unrelated
            queries or personal files are never sent to Open-Meteo.
          </p>
          <p>
            Application logs redact <code className="font-mono text-xs">?q=...</code> query
            parameters by default (<code className="font-mono text-xs">LOG_SEARCH_QUERIES=false</code>),
            and no analytics or telemetry SDKs are loaded.
          </p>
        </div>
      </SettingsSection>

      <SettingsSection
        title="3. What Is Stored Locally"
        description="Data persisted on your machine for search and preferences."
      >
        <ul className="px-5 py-4 text-sm text-zinc-600 dark:text-zinc-300 space-y-2 list-disc pl-9 leading-relaxed">
          <li>
            <strong>Document Metadata &amp; FTS5 Index:</strong> File names, paths, sizes, hashes,
            and extracted text stored in local SQLite (<code className="font-mono text-xs">documents</code>{" "}
            and <code className="font-mono text-xs">documents_fts</code>).
          </li>
          <li>
            <strong>Local Search History:</strong> Currently{" "}
            <strong>{historyEnabled ? "enabled" : "disabled"}</strong> ({recentSearchCount} saved{" "}
            {recentSearchCount === 1 ? "query" : "queries"} in SQLite{" "}
            <code className="font-mono text-xs">search_history</code> and browser cache).
          </li>
          <li>
            <strong>Application Preferences:</strong> Theme, SearXNG URL, safe-search level, and
            request timeout stored locally in <code className="font-mono text-xs">application_settings</code>.
          </li>
        </ul>
      </SettingsSection>

      <SettingsSection
        title="4. How to Delete Your Information"
        description="Remove individual items or wipe stored local data at any time."
      >
        <SettingsRow
          label="Delete individual or all search history"
          description="Remove single queries from Home or Settings, or wipe all saved search history."
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/settings")}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Manage in Settings
            </button>
            <button
              type="button"
              disabled={recentSearchCount === 0}
              onClick={() => setConfirmClearHistory(true)}
              className="rounded-lg border border-neonrose-500/35 px-3 py-1.5 text-xs font-medium text-neonrose-600 transition hover:bg-neonrose-500/10 disabled:opacity-40 dark:text-neonrose-300 dark:hover:bg-neonrose-500/15 cursor-pointer"
            >
              Clear All History
            </button>
          </div>
        </SettingsRow>

        <SettingsRow
          label="Remove individual documents or clear the personal index"
          description="Delete single files on My Files, or wipe all indexed metadata and FTS5 entries without touching your original files on disk."
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/files")}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
            >
              Open My Files
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearIndex(true)}
              className="rounded-lg border border-neonrose-500/35 px-3 py-1.5 text-xs font-medium text-neonrose-600 transition hover:bg-neonrose-500/10 dark:text-neonrose-300 dark:hover:bg-neonrose-500/15 cursor-pointer"
            >
              Clear Personal Index
            </button>
          </div>
        </SettingsRow>
      </SettingsSection>

      <ConfirmDialog
        open={confirmClearHistory}
        title="Clear all local search history?"
        description="This permanently removes all saved search queries from local storage."
        confirmLabel="Clear History"
        onCancel={() => setConfirmClearHistory(false)}
        onConfirm={() => {
          setConfirmClearHistory(false);
          void onClearHistory().then(() => setFeedback("All local search history cleared."));
        }}
      />

      <ConfirmDialog
        open={confirmClearIndex}
        title="Clear personal search index?"
        description="Deletes all indexed document records and FTS5 full-text entries. Original files on disk remain untouched."
        confirmLabel="Clear Index"
        onCancel={() => setConfirmClearIndex(false)}
        onConfirm={() => {
          setConfirmClearIndex(false);
          void onClearLocalIndex().then(() => setFeedback("Personal search index cleared."));
        }}
      />
    </div>
  );
}
