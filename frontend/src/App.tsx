import { useCallback, useEffect, useState } from "react";
import { AppShell, type InAppViewerState } from "./components/layout/AppShell";
import { RouterProvider, useRouter } from "./context/RouterContext";
import { ThemeProvider } from "./context/ThemeContext";
import { useAppSettings } from "./hooks/useAppSettings";
import { useHealthCheck } from "./hooks/useHealthCheck";
import { useRecentSearches } from "./hooks/useRecentSearches";
import { HomePage } from "./pages/HomePage";
import { MyFilesPage } from "./pages/MyFilesPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { SearchResultsPage } from "./pages/SearchResultsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { setRuntimeApiBaseUrl } from "./services/apiClient";
import type { SearchMode } from "./types/search";
import {
  closeInAppUrl,
  getDesktopBackendConfig,
  isTauriDesktop,
  openInAppUrl,
} from "./utils/tauriBridge";

function AppContent() {
  const { path, navigateToSearch } = useRouter();
  const healthState = useHealthCheck();
  const appSettings = useAppSettings();
  const {
    items: recentSearches,
    recordSearch,
    deleteSearch,
    clearHistory,
  } = useRecentSearches(appSettings.settings.historyEnabled);

  const [inAppViewer, setInAppViewer] = useState<InAppViewerState | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const isDesktop = isTauriDesktop();

  const handleCloseInAppViewer = useCallback(() => {
    setInAppViewer(null);
    setViewerError(null);
    if (isDesktop) {
      void closeInAppUrl();
    }
  }, [isDesktop]);

  const handleOpenWebResult = useCallback(
    (url: string, title: string) => {
      setViewerError(null);
      if (isDesktop) {
        setInAppViewer({ url, title });
        void openInAppUrl(url, 56).catch((err) => {
          setViewerError(err instanceof Error ? err.message : "Failed to open webpage in app.");
          setInAppViewer(null);
        });
        return;
      }
      setInAppViewer({ url, title });
    },
    [isDesktop]
  );

  // Close in-app desktop webview if user presses Escape in the header or navigates away.
  useEffect(() => {
    if (path !== "/search" && inAppViewer) {
      handleCloseInAppViewer();
    }
  }, [path, inAppViewer, handleCloseInAppViewer]);

  const handleSubmitSearch = async (query: string, mode: SearchMode) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    handleCloseInAppViewer();
    await recordSearch(trimmed, mode);
    navigateToSearch(trimmed, mode);
  };

  return (
    <AppShell
      healthState={healthState}
      inAppViewer={inAppViewer}
      onCloseInAppViewer={handleCloseInAppViewer}
      isDesktopViewerActive={isDesktop && inAppViewer !== null}
    >
      {viewerError ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-neonrose-500/35 bg-neonrose-500/10 px-4 py-3 text-sm text-neonrose-900 dark:text-neonrose-200"
        >
          {viewerError}
        </div>
      ) : null}

      {path === "/" ? (
        <HomePage
          historyEnabled={appSettings.settings.historyEnabled}
          autocompleteEnabled={appSettings.settings.autocompleteEnabled}
          recentSearches={recentSearches}
          onSubmitSearch={handleSubmitSearch}
          onDeleteRecentSearch={deleteSearch}
        />
      ) : path === "/search" ? (
        <SearchResultsPage
          recentSearches={appSettings.settings.historyEnabled ? recentSearches : []}
          historyEnabled={appSettings.settings.historyEnabled}
          autocompleteEnabled={appSettings.settings.autocompleteEnabled}
          inAppViewer={inAppViewer}
          onOpenWebResult={handleOpenWebResult}
          onCloseInAppViewer={handleCloseInAppViewer}
          onDeleteRecentSearch={deleteSearch}
          onSubmitSearch={handleSubmitSearch}
        />
      ) : path === "/files" ? (
        <MyFilesPage />
      ) : path === "/privacy" ? (
        <PrivacyPage
          searxngUrl={appSettings.settings.searxngUrl}
          historyEnabled={appSettings.settings.historyEnabled}
          recentSearchCount={recentSearches.length}
          onClearHistory={clearHistory}
          onClearLocalIndex={appSettings.clearLocalIndex}
        />
      ) : (
        <SettingsPage
          healthState={healthState}
          appSettings={appSettings}
          recentSearches={recentSearches}
          onDeleteRecentSearch={deleteSearch}
          onClearHistory={clearHistory}
        />
      )}
    </AppShell>
  );
}

export function App() {
  const [desktopReady, setDesktopReady] = useState<boolean>(() => !isTauriDesktop());
  const [desktopError, setDesktopError] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauriDesktop()) return;

    let active = true;
    getDesktopBackendConfig()
      .then((config) => {
        if (!active) return;
        if (config?.baseUrl) {
          setRuntimeApiBaseUrl(config.baseUrl);
        }
        setDesktopReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setDesktopError(
          err instanceof Error ? err.message : "Failed to connect to local desktop backend."
        );
      });

    return () => {
      active = false;
    };
  }, []);

  if (desktopError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-6 text-jet-950 dark:bg-jet-950 dark:text-zinc-100">
        <div className="max-w-md rounded-xl border border-neonrose-500/35 bg-neonrose-500/10 p-5 text-sm text-neonrose-900 dark:text-neonrose-200">
          <p className="font-semibold">Desktop Backend Failed to Start</p>
          <p className="mt-1">{desktopError}</p>
        </div>
      </div>
    );
  }

  if (!desktopReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-jet-950 dark:text-cerulean-300">
        Starting local Neural Search engine...
      </div>
    );
  }

  return (
    <ThemeProvider>
      <RouterProvider>
        <AppContent />
      </RouterProvider>
    </ThemeProvider>
  );
}

export default App;
