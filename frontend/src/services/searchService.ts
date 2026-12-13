import { apiGet } from "./apiClient";
import { mapWeatherPayload, type BackendWeatherPayload } from "./weatherService";
import type {
  PersonalSearchResult,
  SearchMode,
  SearchSourceError,
  UnifiedSearchResponse,
  WebSearchResult,
} from "../types/search";
import type { WeatherFocusMetric, WeatherTimeframe } from "../types/weather";

export interface SearchQueryParams {
  query: string;
  mode: SearchMode;
  page?: number;
  limit?: number;
}

interface BackendWebSearchItem {
  id: string;
  title: string;
  url: string;
  description: string;
  domain: string;
  engine?: string | null;
  source: "web";
}

interface BackendPersonalSearchItem {
  id: string;
  document_id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  snippet: string;
  score: number;
  modified_at: string;
  indexed_at: string;
  source: "personal";
}

interface BackendSourceError {
  source: "web" | "personal";
  code: string;
  message: string;
}

interface BackendUnifiedSearchResponse {
  query: string;
  search_type: SearchMode;
  page: number;
  limit: number;
  web_results: BackendWebSearchItem[];
  personal_results: BackendPersonalSearchItem[];
  total_web_results: number;
  total_personal_results: number;
  total_results: number;
  duration_ms: number;
  source_errors: BackendSourceError[];
  privacy_notice?: string | null;
  weather?: BackendWeatherPayload | null;
  weather_prompt?: {
    detected: boolean;
    timeframe: WeatherTimeframe;
    focus_metric: WeatherFocusMetric;
    needs_location: boolean;
  } | null;
  weather_error?: {
    code: string;
    message: string;
    attempted_location?: string | null;
  } | null;
}

export interface SearchService {
  search(params: SearchQueryParams, signal?: AbortSignal): Promise<UnifiedSearchResponse>;
}

function mapUnifiedResponse(data: BackendUnifiedSearchResponse): UnifiedSearchResponse {
  const webResults: WebSearchResult[] = (data.web_results ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    url: item.url,
    domain: item.domain,
    snippet: item.description,
    engine: item.engine ?? undefined,
    source: "web",
  }));

  const personalResults: PersonalSearchResult[] = (data.personal_results ?? []).map((item) => ({
    id: item.id,
    documentId: item.document_id,
    fileName: item.file_name,
    filePath: item.file_path,
    fileType: item.file_type,
    snippet: item.snippet,
    score: item.score,
    modifiedAt: item.modified_at,
    source: "personal",
  }));

  const sourceErrors: SearchSourceError[] = (data.source_errors ?? []).map((err) => ({
    source: err.source,
    message: err.message,
  }));

  return {
    query: data.query,
    mode: data.search_type,
    webResults,
    personalResults,
    totalWebResults: data.total_web_results,
    totalPersonalResults: data.total_personal_results,
    durationMs: data.duration_ms,
    sourceErrors: sourceErrors.length > 0 ? sourceErrors : undefined,
    privacyNotice: data.privacy_notice ?? undefined,
    weather: data.weather ? mapWeatherPayload(data.weather) : undefined,
    weatherPrompt: data.weather_prompt
      ? {
          detected: data.weather_prompt.detected,
          timeframe: data.weather_prompt.timeframe,
          focusMetric: data.weather_prompt.focus_metric,
          needsLocation: data.weather_prompt.needs_location,
        }
      : undefined,
    weatherError: data.weather_error
      ? {
          code: data.weather_error.code,
          message: data.weather_error.message,
          attemptedLocation: data.weather_error.attempted_location ?? undefined,
        }
      : undefined,
  };
}

export const searchService: SearchService = {
  async search(params: SearchQueryParams, signal?: AbortSignal): Promise<UnifiedSearchResponse> {
    const searchParams = new URLSearchParams({
      q: params.query.trim(),
      type: params.mode,
    });
    if (params.page !== undefined) {
      searchParams.set("page", String(params.page));
    }
    if (params.limit !== undefined) {
      searchParams.set("limit", String(params.limit));
    }

    const { data } = await apiGet<BackendUnifiedSearchResponse>(
      `/search?${searchParams.toString()}`,
      signal,
      12000
    );
    return mapUnifiedResponse(data);
  },
};
