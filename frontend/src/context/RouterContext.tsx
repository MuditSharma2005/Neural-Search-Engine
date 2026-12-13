import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { SearchMode } from "../types/search";

export type AppRoutePath = "/" | "/search" | "/files" | "/settings" | "/privacy";

interface LocationState {
  path: AppRoutePath;
  query: string;
  mode: SearchMode;
}

interface RouterContextValue extends LocationState {
  navigate: (path: AppRoutePath) => void;
  navigateToSearch: (query: string, mode: SearchMode) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function normalizePath(pathname: string): AppRoutePath {
  if (
    pathname === "/search" ||
    pathname === "/files" ||
    pathname === "/settings" ||
    pathname === "/privacy"
  ) {
    return pathname;
  }
  return "/";
}

function normalizeMode(raw: string | null): SearchMode {
  if (raw === "web" || raw === "personal" || raw === "all") {
    return raw;
  }
  return "all";
}

function readBrowserLocation(): LocationState {
  const params = new URLSearchParams(window.location.search);
  return {
    path: normalizePath(window.location.pathname),
    query: params.get("q") ?? "",
    mode: normalizeMode(params.get("mode")),
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<LocationState>(() => readBrowserLocation());

  useEffect(() => {
    const handlePopState = () => {
      setLocation(readBrowserLocation());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = useCallback((path: AppRoutePath) => {
    const next: LocationState = { path, query: "", mode: "all" };
    if (window.location.pathname !== path || window.location.search !== "") {
      window.history.pushState(null, "", path);
    }
    setLocation(next);
  }, []);

  const navigateToSearch = useCallback((query: string, mode: SearchMode) => {
    const trimmed = query.trim();
    const params = new URLSearchParams();
    if (trimmed) {
      params.set("q", trimmed);
    }
    params.set("mode", mode);
    const targetUrl = `/search?${params.toString()}`;
    window.history.pushState(null, "", targetUrl);
    setLocation({
      path: "/search",
      query: trimmed,
      mode,
    });
  }, []);

  return (
    <RouterContext.Provider
      value={{
        ...location,
        navigate,
        navigateToSearch,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error("useRouter must be used within a RouterProvider");
  }
  return ctx;
}
