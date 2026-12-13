import { useCallback, useEffect, useState } from "react";
import { historyService } from "../services/historyService";
import type { RecentSearchItem, SearchMode } from "../types/search";

export function useRecentSearches(historyEnabled: boolean) {
  const [items, setItems] = useState<RecentSearchItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const recent = await historyService.getRecentSearches();
      setItems(recent);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const recordSearch = useCallback(
    async (query: string, mode: SearchMode) => {
      if (!historyEnabled) return;
      const updated = await historyService.recordSearch(query, mode);
      setItems(updated);
    },
    [historyEnabled]
  );

  const deleteSearch = useCallback(async (id: string) => {
    const updated = await historyService.deleteSearch(id);
    setItems(updated);
  }, []);

  const clearHistory = useCallback(async () => {
    await historyService.clearHistory();
    setItems([]);
  }, []);

  return {
    items,
    isLoading,
    recordSearch,
    deleteSearch,
    clearHistory,
    refresh: loadHistory,
  };
}
