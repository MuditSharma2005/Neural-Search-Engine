import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { autocompleteService, buildLocalHistoryFallback } from "../services/autocompleteService";
import type { AutocompleteSuggestion, RecentSearchItem, SearchMode } from "../types/search";

interface UseAutocompleteOptions {
  query: string;
  mode: SearchMode;
  historyItems: RecentSearchItem[];
  enabled?: boolean;
  historyEnabled?: boolean;
  debounceMs?: number;
  minLength?: number;
  limit?: number;
}

export interface UseAutocompleteState {
  suggestions: AutocompleteSuggestion[];
  isLoading: boolean;
  isOpen: boolean;
  activeIndex: number;
  webSourceStatus: "ok" | "unavailable" | "disabled";
  open: () => void;
  close: () => void;
  setActiveIndex: (index: number) => void;
  moveNext: () => void;
  movePrev: () => void;
  markHistoryRemoved: (historyId: string) => void;
}

export function useAutocomplete({
  query,
  mode,
  historyItems,
  enabled = true,
  historyEnabled = true,
  debounceMs = 300,
  minLength = 2,
  limit = 8,
}: UseAutocompleteOptions): UseAutocompleteState {
  const trimmed = query.trim();
  const eligible = enabled && trimmed.length >= minLength;

  const [remoteSuggestions, setRemoteSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [removedHistoryIds, setRemovedHistoryIds] = useState<Set<string>>(() => new Set());
  const [webSourceStatus, setWebSourceStatus] = useState<"ok" | "unavailable" | "disabled">("ok");
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const debounceRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isFocusedRef = useRef(false);

  const localFallback = useMemo(() => {
    if (!eligible || !historyEnabled) return [];
    return buildLocalHistoryFallback(trimmed, historyItems, 4);
  }, [eligible, historyEnabled, trimmed, historyItems]);

  const suggestions = useMemo(() => {
    if (!eligible) return [];
    const merged: AutocompleteSuggestion[] = [];
    const seen = new Set<string>();

    // Prefer backend-ranked results, while preserving immediate local history matches.
    const ordered = [...localFallback, ...remoteSuggestions].sort((a, b) => b.score - a.score);
    for (const item of ordered) {
      if (item.category === "history") {
        if (!historyEnabled) {
          continue;
        }
        if (
          item.historyId &&
          (removedHistoryIds.has(item.historyId) ||
            !historyItems.some((h) => h.id === item.historyId))
        ) {
          continue;
        }
      }
      const key = item.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= limit) break;
    }
    return merged;
  }, [
    eligible,
    localFallback,
    remoteSuggestions,
    historyItems,
    historyEnabled,
    removedHistoryIds,
    limit,
  ]);

  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;

    if (!eligible) {
      setRemoteSuggestions([]);
      setIsLoading(false);
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (isFocusedRef.current) {
      setIsOpen(true);
    }
    setActiveIndex(-1);
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    debounceRef.current = window.setTimeout(() => {
      void autocompleteService
        .suggest({ query: trimmed, mode, limit }, controller.signal)
        .then((response) => {
          if (controller.signal.aborted) return;
          setRemoteSuggestions(response.suggestions);
          setWebSourceStatus(response.webSourceStatus);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          // Graceful fallback: retain local history suggestions even if API fails.
          setRemoteSuggestions([]);
          setWebSourceStatus("unavailable");
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsLoading(false);
          }
        });
    }, debounceMs);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      controller.abort();
    };
  }, [eligible, trimmed, mode, limit, debounceMs]);

  const open = useCallback(() => {
    isFocusedRef.current = true;
    if (eligible) {
      setIsOpen(true);
    }
  }, [eligible]);

  const close = useCallback(() => {
    isFocusedRef.current = false;
    setIsOpen(false);
    setActiveIndex(-1);
  }, []);

  const moveNext = useCallback(() => {
    if (!isOpen && eligible && suggestions.length > 0) {
      setIsOpen(true);
      setActiveIndex(0);
      return;
    }
    if (suggestions.length === 0) return;
    setActiveIndex((prev) => (prev + 1 >= suggestions.length ? -1 : prev + 1));
  }, [isOpen, eligible, suggestions.length]);

  const movePrev = useCallback(() => {
    if (!isOpen && eligible && suggestions.length > 0) {
      setIsOpen(true);
      setActiveIndex(suggestions.length - 1);
      return;
    }
    if (suggestions.length === 0) return;
    setActiveIndex((prev) => (prev <= 0 ? (prev === -1 ? suggestions.length - 1 : -1) : prev - 1));
  }, [isOpen, eligible, suggestions.length]);

  const markHistoryRemoved = useCallback((historyId: string) => {
    setRemovedHistoryIds((prev) => {
      const next = new Set(prev);
      next.add(historyId);
      return next;
    });
  }, []);

  return {
    suggestions,
    isLoading,
    isOpen: eligible && isOpen,
    activeIndex,
    webSourceStatus,
    open,
    close,
    setActiveIndex,
    moveNext,
    movePrev,
    markHistoryRemoved,
  };
}
