const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const DEFAULT_API_PREFIX = "/api/v1";
const DEFAULT_TIMEOUT_MS = 5000;

let runtimeApiBaseUrl: string | null = null;

export function setRuntimeApiBaseUrl(url: string | null): void {
  runtimeApiBaseUrl = url ? url.trim().replace(/\/+$/, "") : null;
}

export class ApiError extends Error {
  readonly statusCode: number | null;
  readonly details: unknown;

  constructor(message: string, statusCode: number | null = null, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

function getApiBaseUrl(): string {
  if (runtimeApiBaseUrl) return runtimeApiBaseUrl;
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  return (configured || DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

function getApiPrefix(): string {
  const configured = import.meta.env.VITE_API_PREFIX?.trim();
  if (!configured) return DEFAULT_API_PREFIX;
  return configured.startsWith("/") ? configured.replace(/\/+$/, "") : `/${configured}`;
}

function getTimeoutMs(): number {
  const parsed = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${getApiPrefix()}${normalizedPath}`;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<{ data: T; latencyMs: number; url: string }> {
  const { method = "GET", body, signal: externalSignal, timeoutMs: customTimeout } = options;
  const url = buildApiUrl(path);
  const timeoutMs = customTimeout ?? getTimeoutMs();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  let requestBody: BodyInit | undefined;

  if (body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      signal: controller.signal,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const text = await response.text();
    let parsedBody: unknown = null;

    if (text) {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        parsedBody = text;
      }
    }

    if (!response.ok) {
      const errorMessage = extractErrorMessage(parsedBody, response.status);
      throw new ApiError(errorMessage, response.status, parsedBody);
    }

    return {
      data: parsedBody as T,
      latencyMs,
      url,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(`Request to ${url} timed out after ${timeoutMs}ms or was cancelled.`);
    }
    throw new ApiError(
      error instanceof Error
        ? `Unable to reach backend at ${url}: ${error.message}`
        : `Unable to reach backend at ${url}.`
    );
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

function extractErrorMessage(parsedBody: unknown, statusCode: number): string {
  if (typeof parsedBody === "object" && parsedBody !== null) {
    if ("detail" in parsedBody && typeof (parsedBody as { detail?: unknown }).detail === "string") {
      return (parsedBody as { detail: string }).detail;
    }
    if (
      "database" in parsedBody &&
      typeof (parsedBody as { database?: { error?: string } }).database?.error === "string"
    ) {
      return `Backend degraded: ${(parsedBody as { database: { error: string } }).database.error}`;
    }
  }
  return `Request failed with HTTP ${statusCode}`;
}

export async function apiGet<T>(path: string, externalSignal?: AbortSignal, timeoutMs?: number) {
  return apiRequest<T>(path, { method: "GET", signal: externalSignal, timeoutMs });
}

export async function apiPost<T>(path: string, body?: unknown, externalSignal?: AbortSignal) {
  return apiRequest<T>(path, { method: "POST", body, signal: externalSignal });
}

export async function apiPut<T>(path: string, body?: unknown, externalSignal?: AbortSignal) {
  return apiRequest<T>(path, { method: "PUT", body, signal: externalSignal });
}

export async function apiDelete<T>(path: string, externalSignal?: AbortSignal) {
  return apiRequest<T>(path, { method: "DELETE", signal: externalSignal });
}
