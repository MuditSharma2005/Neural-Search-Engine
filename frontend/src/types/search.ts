import type { WeatherData, WeatherError, WeatherPrompt } from "./weather";

export type SearchMode = "all" | "web" | "personal";

export type ResultSource = "web" | "personal";

export interface WebSearchResult {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  engine?: string;
  source: "web";
}

export interface PersonalSearchResult {
  id: string;
  documentId: string;
  fileName: string;
  filePath: string;
  fileType: string;
  snippet: string;
  score?: number;
  modifiedAt?: string;
  source: "personal";
}

export interface SearchSourceError {
  source: ResultSource;
  message: string;
}

export interface UnifiedSearchResponse {
  query: string;
  mode: SearchMode;
  webResults: WebSearchResult[];
  personalResults: PersonalSearchResult[];
  totalWebResults: number;
  totalPersonalResults: number;
  durationMs: number;
  sourceErrors?: SearchSourceError[];
  privacyNotice?: string;
  weather?: WeatherData;
  weatherPrompt?: WeatherPrompt;
  weatherError?: WeatherError;
}

export interface RecentSearchItem {
  id: string;
  query: string;
  mode: SearchMode;
  searchedAt: string;
}

export type AutocompleteCategory = "history" | "web" | "personal";

export interface AutocompleteSuggestion {
  id: string;
  text: string;
  category: AutocompleteCategory;
  subLabel?: string;
  historyId?: string;
  documentId?: string;
  fileName?: string;
  filePath?: string;
  fileType?: string;
  score: number;
}

export interface AutocompleteResponse {
  query: string;
  searchType: SearchMode;
  suggestions: AutocompleteSuggestion[];
  totalSuggestions: number;
  webSourceStatus: "ok" | "unavailable" | "disabled";
  durationMs: number;
}
