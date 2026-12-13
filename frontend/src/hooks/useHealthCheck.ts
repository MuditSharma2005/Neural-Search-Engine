import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, buildApiUrl } from "../services/apiClient";
import { fetchHealthStatus } from "../services/healthService";
import type { HealthCheckResult } from "../types/health";

export interface UseHealthCheckState {
  data: HealthCheckResult | null;
  isLoading: boolean;
  error: string | null;
  endpointUrl: string;
  lastCheckedAt: string | null;
  refetch: () => Promise<void>;
}

export function useHealthCheck(): UseHealthCheckState {
  const endpointUrl = buildApiUrl("/health");
  const [data, setData] = useState<HealthCheckResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const runCheck = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const result = await fetchHealthStatus(controller.signal);
      if (controller.signal.aborted) return;

      setData(result);
      setLastCheckedAt(new Date().toISOString());
    } catch (err) {
      if (controller.signal.aborted) return;

      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unexpected error while checking backend health.";
      setError(message);
      setData(null);
      setLastCheckedAt(new Date().toISOString());
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void runCheck();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [runCheck]);

  return {
    data,
    isLoading,
    error,
    endpointUrl,
    lastCheckedAt,
    refetch: runCheck,
  };
}
