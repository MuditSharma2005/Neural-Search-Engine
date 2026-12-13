import type { ReactNode } from "react";
import { useRouter, type AppRoutePath } from "../../context/RouterContext";
import type { UseHealthCheckState } from "../../hooks/useHealthCheck";
import { openExternalUrlInBrowser } from "../../utils/tauriBridge";
import { Logo } from "../common/Logo";
import { ThemeToggle } from "../common/ThemeToggle";

export interface InAppViewerState {
  url: string;
  title: string;
}

interface AppShellProps {
  healthState: UseHealthCheckState;
  inAppViewer?: InAppViewerState | null;
  onCloseInAppViewer?: () => void;
  isDesktopViewerActive?: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { path: AppRoutePath; label: string }[] = [
  { path: "/", label: "Search" },
  { path: "/files", label: "My Files" },
  { path: "/settings", label: "Settings" },
  { path: "/privacy", label: "Privacy" },
];

export function AppShell({
  healthState,
  inAppViewer = null,
  onCloseInAppViewer,
  isDesktopViewerActive = false,
  children,
}: AppShellProps) {
  const appName = import.meta.env.VITE_APP_NAME?.trim() || "Neural Search";
  const { path, navigate } = useRouter();

  const backendHealthy =
    !healthState.isLoading && !healthState.error && healthState.data?.health.status === "ok";
  const backendStatusLabel = healthState.isLoading
    ? "Checking backend"
    : backendHealthy
      ? "Local API ready"
      : "Backend offline";

  const statusDotClass = healthState.isLoading
    ? "bg-amber-400 animate-pulse"
    : backendHealthy
      ? "bg-cerulean-400 shadow-[0_0_8px_rgba(51,191,255,0.8)]"
      : "bg-neonrose-500 shadow-[0_0_8px_rgba(255,46,126,0.75)]";

  const handleNavClick = (targetPath: AppRoutePath) => {
    if (inAppViewer && onCloseInAppViewer) {
      onCloseInAppViewer();
    }
    navigate(targetPath);
  };

  return (
    <div className="min-h-screen flex flex-col text-jet-950 dark:text-zinc-100 transition-colors duration-150">
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/80 backdrop-blur-md dark:border-jet-800/90 dark:bg-jet-950/85">
        <div className="h-[2px] w-full bg-gradient-to-r from-cerulean-500 via-cerulean-400 to-neonrose-500" />
        {isDesktopViewerActive && inAppViewer ? (
          <div className="mx-auto flex max-w-full items-center justify-between gap-3 px-4 h-14">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onCloseInAppViewer}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-jet-900 transition hover:border-cerulean-500/50 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 dark:border-jet-700 dark:bg-jet-900 dark:text-zinc-100 dark:hover:border-cerulean-400/60 dark:hover:bg-jet-850 cursor-pointer"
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

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void openExternalUrlInBrowser(inAppViewer.url)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-neonrose-500/50 hover:text-neonrose-600 dark:border-jet-700 dark:bg-jet-900 dark:text-zinc-200 dark:hover:border-neonrose-400/50 dark:hover:text-neonrose-300 cursor-pointer"
              >
                External ↗
              </button>
              <ThemeToggle />
            </div>
          </div>
        ) : (
          <>
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 h-14">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => handleNavClick("/")}
                  className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 rounded-lg cursor-pointer"
                >
                  <Logo size="sm" />
                  <span className="text-sm font-semibold tracking-tight text-jet-950 dark:text-white">
                    {appName}
                  </span>
                </button>

                <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-1">
                  {NAV_ITEMS.map((item) => {
                    const isActive =
                      item.path === "/"
                        ? path === "/" || path === "/search"
                        : path === item.path;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => handleNavClick(item.path)}
                        aria-current={isActive ? "page" : undefined}
                        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${
                          isActive
                            ? "border border-cerulean-500/30 bg-gradient-to-r from-cerulean-500/15 to-neonrose-500/15 text-cerulean-700 dark:border-cerulean-400/35 dark:text-white"
                            : "border border-transparent text-zinc-600 hover:bg-zinc-200/60 hover:text-jet-950 dark:text-zinc-400 dark:hover:bg-jet-850 dark:hover:text-zinc-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleNavClick("/settings")}
                  title={backendStatusLabel}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-cerulean-500/50 hover:text-jet-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 dark:border-jet-800 dark:bg-jet-900 dark:text-zinc-300 dark:hover:border-cerulean-400/50 dark:hover:text-white cursor-pointer"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
                  <span className="hidden md:inline">{backendStatusLabel}</span>
                </button>

                <ThemeToggle />
              </div>
            </div>

            <nav
              aria-label="Mobile navigation"
              className="flex sm:hidden border-t border-zinc-200/80 dark:border-jet-800 px-4 py-1.5 gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.path === "/" ? path === "/" || path === "/search" : path === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNavClick(item.path)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "border border-cerulean-500/30 bg-gradient-to-r from-cerulean-500/15 to-neonrose-500/15 text-cerulean-700 dark:border-cerulean-400/35 dark:text-white"
                        : "text-zinc-600 hover:text-jet-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </>
        )}
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-8 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-zinc-200/80 dark:border-jet-800/90 py-5 px-4 sm:px-6">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-500">
          <span>{appName} — Local-first hybrid search</span>
          <span>Personal documents remain on your device</span>
        </div>
      </footer>
    </div>
  );
}
