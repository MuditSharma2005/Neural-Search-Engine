import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export interface DesktopBackendConfig {
  baseUrl: string;
  appDataDir: string;
  databasePath: string;
  isDesktop: boolean;
}

let cachedConfig: DesktopBackendConfig | null = null;

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getDesktopBackendConfig(): Promise<DesktopBackendConfig | null> {
  if (!isTauriDesktop()) return null;
  if (cachedConfig) return cachedConfig;

  cachedConfig = await invoke<DesktopBackendConfig>("get_backend_config");
  return cachedConfig;
}

export async function pickNativeFiles(): Promise<string[] | null> {
  if (!isTauriDesktop()) return null;
  const selected = await open({
    multiple: true,
    directory: false,
    title: "Select Personal Documents to Index",
    filters: [
      {
        name: "Supported Documents",
        extensions: ["pdf", "txt", "docx", "md"],
      },
    ],
  });
  if (!selected) return null;
  return Array.isArray(selected) ? selected : [selected];
}

export async function pickNativeFolder(): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  const selected = await open({
    multiple: false,
    directory: true,
    title: "Select Local Folder to Index",
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function openIndexedFileInOs(filePath: string): Promise<void> {
  if (!isTauriDesktop()) {
    throw new Error("Opening original files directly requires the Desktop (Tauri) application.");
  }
  await invoke("open_indexed_file", { filePath });
}

export async function openExternalUrlInBrowser(url: string): Promise<void> {
  if (!isTauriDesktop()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  await invoke("open_external_url", { url });
}

export async function openInAppUrl(url: string, topOffsetPx = 56): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke("open_in_app_url", { url, topOffsetPx });
}

export async function closeInAppUrl(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke("close_in_app_url");
}
