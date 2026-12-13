export type ThemePreference = "light" | "dark" | "system";

export type SafeSearchLevel = "off" | "moderate" | "strict";

export interface AppSettings {
  historyEnabled: boolean;
  searxngUrl: string;
  safeSearch: SafeSearchLevel;
  requestTimeoutMs: number;
  theme: ThemePreference;
  autocompleteEnabled: boolean;
  webAutocompleteEnabled: boolean;
  personalAutocompleteEnabled: boolean;
  autocompleteBackend: string;
}

export interface ClearIndexResult {
  clearedDocuments: number;
  message: string;
}
