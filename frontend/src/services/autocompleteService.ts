import { apiGet } from "./apiClient";
import type {
  AutocompleteCategory,
  AutocompleteResponse,
  AutocompleteSuggestion,
  RecentSearchItem,
  SearchMode,
} from "../types/search";

interface BackendAutocompleteItem {
  id: string;
  text: string;
  category: AutocompleteCategory;
  sub_label?: string | null;
  subLabel?: string | null;
  history_id?: string | null;
  historyId?: string | null;
  document_id?: string | null;
  documentId?: string | null;
  file_name?: string | null;
  fileName?: string | null;
  file_path?: string | null;
  filePath?: string | null;
  file_type?: string | null;
  fileType?: string | null;
  score?: number;
}

interface BackendAutocompleteResponse {
  query: string;
  search_type?: SearchMode;
  searchType?: SearchMode;
  suggestions: BackendAutocompleteItem[];
  total_suggestions?: number;
  totalSuggestions?: number;
  web_source_status?: "ok" | "unavailable" | "disabled";
  webSourceStatus?: "ok" | "unavailable" | "disabled";
  duration_ms?: number;
  durationMs?: number;
}

function mapAutocompleteResponse(data: BackendAutocompleteResponse): AutocompleteResponse {
  const suggestions: AutocompleteSuggestion[] = (data.suggestions ?? []).map((item) => ({
    id: item.id,
    text: item.text,
    category: item.category,
    subLabel: item.sub_label ?? item.subLabel ?? undefined,
    historyId: item.history_id ?? item.historyId ?? undefined,
    documentId: item.document_id ?? item.documentId ?? undefined,
    fileName: item.file_name ?? item.fileName ?? undefined,
    filePath: item.file_path ?? item.filePath ?? undefined,
    fileType: item.file_type ?? item.fileType ?? undefined,
    score: item.score ?? 0,
  }));

  return {
    query: data.query,
    searchType: data.search_type ?? data.searchType ?? "all",
    suggestions,
    totalSuggestions: data.total_suggestions ?? data.totalSuggestions ?? suggestions.length,
    webSourceStatus: data.web_source_status ?? data.webSourceStatus ?? "ok",
    durationMs: data.duration_ms ?? data.durationMs ?? 0,
  };
}

export function buildLocalHistoryFallback(
  query: string,
  historyItems: RecentSearchItem[],
  limit = 6
): AutocompleteSuggestion[] {
  const lowered = query.trim().toLowerCase();
  if (lowered.length < 2) return [];

  const matches = historyItems
    .filter((item) => item.query.toLowerCase().includes(lowered))
    .map((item) => {
      const startsWith = item.query.toLowerCase().startsWith(lowered);
      return {
        id: `local-history-${item.id}`,
        text: item.query,
        category: "history" as const,
        subLabel: `Recent · ${item.mode}`,
        historyId: item.id,
        score: startsWith ? 130 : 100,
      };
    })
    .sort((a, b) => b.score - a.score);

  const deduped: AutocompleteSuggestion[] = [];
  const seen = new Set<string>();
  for (const item of matches) {
    const key = item.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

export const autocompleteService = {
  async suggest(
    params: { query: string; mode: SearchMode; limit?: number },
    signal?: AbortSignal
  ): Promise<AutocompleteResponse> {
    const searchParams = new URLSearchParams({
      q: params.query.trim(),
      type: params.mode,
      limit: String(params.limit ?? 8),
    });

    const { data } = await apiGet<BackendAutocompleteResponse>(
      `/search/autocomplete?${searchParams.toString()}`,
      signal,
      3000
    );
    return mapAutocompleteResponse(data);
  },
};
