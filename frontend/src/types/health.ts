export interface DatabaseHealth {
  connected: boolean;
  engine: "sqlite";
  sqlite_version: string | null;
  fts5_available: boolean;
  error: string | null;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  database: DatabaseHealth;
}

export interface HealthCheckResult {
  health: HealthResponse;
  latencyMs: number;
  endpointUrl: string;
}
