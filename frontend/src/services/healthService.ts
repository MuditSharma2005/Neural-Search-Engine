import { apiGet } from "./apiClient";
import type { HealthCheckResult, HealthResponse } from "../types/health";

export async function fetchHealthStatus(signal?: AbortSignal): Promise<HealthCheckResult> {
  const { data, latencyMs, url } = await apiGet<HealthResponse>("/health", signal);
  return {
    health: data,
    latencyMs,
    endpointUrl: url,
  };
}
