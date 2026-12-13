import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../services/apiClient";
import { searchService } from "../services/searchService";
import type { SearchMode, UnifiedSearchResponse } from "../types/search";

export interface UseSearchState {
  results: UnifiedSearchResponse | null;
  isLoading: boolean;
  error: string | null;
  isEndpointUnavailable: boolean;
  executeSearch: (query: string, mode: SearchMode) => Promise<void>;
}

export function useSearch(query: string, mode: SearchMode): UseSearchState {
  const [results, setResults] = useState<UnifiedSearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isEndpointUnavailable, setIsEndpointUnavailable] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const executeSearch = useCallback(async (targetQuery: string, targetMode: SearchMode) => {
    const trimmed = targetQuery.trim();
    abortControllerRef.current?.abort();

    if (!trimmed) {
      setResults(null);
      setError(null);
      setIsEndpointUnavailable(false);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    setError(null);
    setIsEndpointUnavailable(false);

    try {
      const response = await searchService.search(
        { query: trimmed, mode: targetMode },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setResults(response);
    } catch (err) {
      if (controller.signal.aborted) return;
      setResults(null);
      if (err instanceof ApiError) {
        if (err.statusCode === 404 || err.statusCode === 501) {
          setIsEndpointUnavailable(true);
        }
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Search request failed.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void executeSearch(query, mode);
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [query, mode, executeSearch]);

  return {
    results,
    isLoading,
    error,
    isEndpointUnavailable,
    executeSearch,
  };
}
