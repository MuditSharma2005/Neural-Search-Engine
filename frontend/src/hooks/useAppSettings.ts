import { useCallback, useEffect, useState } from "react";
import { useTheme } from "../context/ThemeContext";
import {
  DEFAULT_APP_SETTINGS,
  readLocalSettings,
  settingsService,
} from "../services/settingsService";
import type { AppSettings, ClearIndexResult } from "../types/settings";

export interface UseAppSettingsState {
  settings: AppSettings;
  isSaving: boolean;
  syncedWithBackend: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  saveSettings: (next: AppSettings) => Promise<void>;
  clearLocalIndex: () => Promise<ClearIndexResult | null>;
  resetDefaults: () => Promise<void>;
}

export function useAppSettings(): UseAppSettingsState {
  const { preference, setPreference } = useTheme();
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...readLocalSettings(),
    theme: preference,
  }));
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [syncedWithBackend, setSyncedWithBackend] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const result = await settingsService.getSettings();
      if (!active) return;
      setSettings({ ...result.settings, theme: preference });
      setSyncedWithBackend(result.syncedWithBackend);
    };
    void load();
    return () => {
      active = false;
    };
  }, [preference]);

  const saveSettings = useCallback(
    async (next: AppSettings) => {
      setIsSaving(true);
      setStatusMessage(null);
      setErrorMessage(null);
      setPreference(next.theme);

      try {
        const result = await settingsService.updateSettings(next);
        setSettings(result.settings);
        setSyncedWithBackend(result.syncedWithBackend);
        setStatusMessage(
          result.syncedWithBackend
            ? "Settings saved and synced with backend."
            : "Preferences saved locally (backend settings endpoint activates in Phase 7)."
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to save settings.");
      } finally {
        setIsSaving(false);
      }
    },
    [setPreference]
  );

  const clearLocalIndex = useCallback(async (): Promise<ClearIndexResult | null> => {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await settingsService.clearLocalIndex();
      setStatusMessage(res.message);
      return res;
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to clear local index until backend indexing endpoints are active."
      );
      return null;
    }
  }, []);

  const resetDefaults = useCallback(async () => {
    await saveSettings(DEFAULT_APP_SETTINGS);
  }, [saveSettings]);

  return {
    settings,
    isSaving,
    syncedWithBackend,
    statusMessage,
    errorMessage,
    saveSettings,
    clearLocalIndex,
    resetDefaults,
  };
}
