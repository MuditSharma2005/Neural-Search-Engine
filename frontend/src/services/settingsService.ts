import { apiDelete, apiGet, apiPut } from "./apiClient";
import type {
  AppSettings,
  ClearIndexResult,
  SafeSearchLevel,
  ThemePreference,
} from "../types/settings";

const LOCAL_SETTINGS_KEY = "neural_search.app_settings";

interface BackendSettingsPayload {
  history_enabled?: boolean;
  historyEnabled?: boolean;
  searxng_url?: string;
  searxngUrl?: string;
  safe_search?: SafeSearchLevel;
  safeSearch?: SafeSearchLevel;
  request_timeout_ms?: number;
  requestTimeoutMs?: number;
  theme?: ThemePreference;
  autocomplete_enabled?: boolean;
  autocompleteEnabled?: boolean;
  web_autocomplete_enabled?: boolean;
  webAutocompleteEnabled?: boolean;
  personal_autocomplete_enabled?: boolean;
  personalAutocompleteEnabled?: boolean;
  autocomplete_backend?: string;
  autocompleteBackend?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  historyEnabled: true,
  searxngUrl: "http://127.0.0.1:8080",
  safeSearch: "moderate",
  requestTimeoutMs: 5000,
  theme: "system",
  autocompleteEnabled: true,
  webAutocompleteEnabled: true,
  personalAutocompleteEnabled: true,
  autocompleteBackend: "",
};

export interface SettingsService {
  getSettings(signal?: AbortSignal): Promise<{ settings: AppSettings; syncedWithBackend: boolean }>;
  updateSettings(
    next: AppSettings,
    signal?: AbortSignal
  ): Promise<{ settings: AppSettings; syncedWithBackend: boolean }>;
  clearLocalIndex(signal?: AbortSignal): Promise<ClearIndexResult>;
}

function fromBackendSettings(
  payload: BackendSettingsPayload,
  fallback: AppSettings
): AppSettings {
  return {
    historyEnabled: payload.history_enabled ?? payload.historyEnabled ?? fallback.historyEnabled,
    searxngUrl: payload.searxng_url ?? payload.searxngUrl ?? fallback.searxngUrl,
    safeSearch: payload.safe_search ?? payload.safeSearch ?? fallback.safeSearch,
    requestTimeoutMs:
      payload.request_timeout_ms ?? payload.requestTimeoutMs ?? fallback.requestTimeoutMs,
    theme: payload.theme ?? fallback.theme,
    autocompleteEnabled:
      payload.autocomplete_enabled ?? payload.autocompleteEnabled ?? fallback.autocompleteEnabled,
    webAutocompleteEnabled:
      payload.web_autocomplete_enabled ??
      payload.webAutocompleteEnabled ??
      fallback.webAutocompleteEnabled,
    personalAutocompleteEnabled:
      payload.personal_autocomplete_enabled ??
      payload.personalAutocompleteEnabled ??
      fallback.personalAutocompleteEnabled,
    autocompleteBackend:
      payload.autocomplete_backend ?? payload.autocompleteBackend ?? fallback.autocompleteBackend,
  };
}

export function readLocalSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function writeLocalSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors gracefully.
  }
}

export const settingsService: SettingsService = {
  async getSettings(
    signal?: AbortSignal
  ): Promise<{ settings: AppSettings; syncedWithBackend: boolean }> {
    const local = readLocalSettings();
    try {
      const { data } = await apiGet<BackendSettingsPayload>("/settings", signal);
      const merged = fromBackendSettings(data, local);
      writeLocalSettings(merged);
      return { settings: merged, syncedWithBackend: true };
    } catch {
      return { settings: local, syncedWithBackend: false };
    }
  },

  async updateSettings(
    next: AppSettings,
    signal?: AbortSignal
  ): Promise<{ settings: AppSettings; syncedWithBackend: boolean }> {
    writeLocalSettings(next);
    try {
      const { data } = await apiPut<BackendSettingsPayload>(
        "/settings",
        {
          history_enabled: next.historyEnabled,
          searxng_url: next.searxngUrl,
          safe_search: next.safeSearch,
          request_timeout_ms: next.requestTimeoutMs,
          theme: next.theme,
          autocomplete_enabled: next.autocompleteEnabled,
          web_autocomplete_enabled: next.webAutocompleteEnabled,
          personal_autocomplete_enabled: next.personalAutocompleteEnabled,
          autocomplete_backend: next.autocompleteBackend,
        },
        signal
      );
      const merged = fromBackendSettings(data, next);
      writeLocalSettings(merged);
      return { settings: merged, syncedWithBackend: true };
    } catch {
      return { settings: next, syncedWithBackend: false };
    }
  },

  async clearLocalIndex(signal?: AbortSignal): Promise<ClearIndexResult> {
    const { data } = await apiDelete<{
      cleared_documents?: number;
      clearedDocuments?: number;
      message: string;
    }>("/documents/index", signal);
    return {
      clearedDocuments: data.cleared_documents ?? data.clearedDocuments ?? 0,
      message: data.message,
    };
  },
};
