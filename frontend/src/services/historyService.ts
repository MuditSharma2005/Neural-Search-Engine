import { apiDelete, apiGet, apiPost } from "./apiClient";
import type { RecentSearchItem, SearchMode } from "../types/search";

const LOCAL_HISTORY_KEY = "neural_search.recent_searches";
const MAX_LOCAL_HISTORY = 12;

interface BackendHistoryItem {
  id: string;
  query: string;
  search_type?: SearchMode;
  mode?: SearchMode;
  searched_at?: string;
  searchedAt?: string;
}

interface BackendHistoryResponse {
  items: BackendHistoryItem[];
  total: number;
}

export interface HistoryService {
  getRecentSearches(signal?: AbortSignal): Promise<RecentSearchItem[]>;
  recordSearch(query: string, mode: SearchMode): Promise<RecentSearchItem[]>;
  deleteSearch(id: string): Promise<RecentSearchItem[]>;
  clearHistory(): Promise<void>;
}

function normalizeHistoryItem(item: BackendHistoryItem): RecentSearchItem {
  return {
    id: item.id,
    query: item.query,
    mode: item.search_type ?? item.mode ?? "all",
    searchedAt: item.searched_at ?? item.searchedAt ?? new Date().toISOString(),
  };
}

function readLocalHistory(): RecentSearchItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentSearchItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: RecentSearchItem[]): void {
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

export const historyService: HistoryService = {
  async getRecentSearches(signal?: AbortSignal): Promise<RecentSearchItem[]> {
    try {
      const { data } = await apiGet<BackendHistoryResponse | BackendHistoryItem[]>(
        "/history",
        signal
      );
      const rawItems = Array.isArray(data) ? data : data.items ?? [];
      const normalized = rawItems.map(normalizeHistoryItem);
      writeLocalHistory(normalized);
      return normalized;
    } catch {
      return readLocalHistory();
    }
  },

  async recordSearch(query: string, mode: SearchMode): Promise<RecentSearchItem[]> {
    const normalized = query.trim();
    if (!normalized) return readLocalHistory();

    let savedItem: RecentSearchItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      query: normalized,
      mode,
      searchedAt: new Date().toISOString(),
    };

    try {
      const { data } = await apiPost<BackendHistoryItem | null>("/history", {
        query: normalized,
        search_type: mode,
      });
      if (data) {
        savedItem = normalizeHistoryItem(data);
      }
    } catch {
      // Local browser history remains functional if backend is temporarily unreachable.
    }

    const existing = readLocalHistory().filter(
      (item) => !(item.query.toLowerCase() === normalized.toLowerCase() && item.mode === mode)
    );
    const updated = [savedItem, ...existing].slice(0, MAX_LOCAL_HISTORY);
    writeLocalHistory(updated);
    return updated;
  },

  async deleteSearch(id: string): Promise<RecentSearchItem[]> {
    const updated = readLocalHistory().filter((item) => item.id !== id);
    writeLocalHistory(updated);

    try {
      await apiDelete<void>(`/history/${encodeURIComponent(id)}`);
    } catch {
      // Fallback already persisted locally.
    }

    return updated;
  },

  async clearHistory(): Promise<void> {
    try {
      window.localStorage.removeItem(LOCAL_HISTORY_KEY);
    } catch {
      // Ignore storage errors.
    }

    try {
      await apiDelete<void>("/history");
    } catch {
      // Local history already cleared.
    }
  },
};
