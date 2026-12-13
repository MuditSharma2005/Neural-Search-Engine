import type { UseHealthCheckState } from "../../hooks/useHealthCheck";

interface HealthDiagnosticsProps {
  healthState: UseHealthCheckState;
}

export function HealthDiagnostics({ healthState }: HealthDiagnosticsProps) {
  const { data, isLoading, error, endpointUrl, refetch } = healthState;

  return (
    <div className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Local Backend &amp; SQLite FTS5 Status
          </p>
          <p className="mt-0.5 text-xs font-mono text-zinc-500 dark:text-zinc-400 break-all">
            {endpointUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isLoading}
          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
        >
          {isLoading ? "Checking..." : "Check Connection"}
        </button>
      </div>

      {error ? (
        <p className="mt-3 text-xs text-neonrose-600 dark:text-neonrose-400">{error}</p>
      ) : data ? (
        <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50 p-3 text-xs dark:border-jet-800 dark:bg-jet-950/70">
          <div>
            <dt className="text-zinc-500">Service</dt>
            <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
              {data.health.status === "ok" ? "Healthy" : "Degraded"} (v{data.health.version})
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">SQLite</dt>
            <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
              {data.health.database.connected
                ? `Connected (${data.health.database.sqlite_version ?? "unknown"})`
                : "Disconnected"}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">FTS5 Engine</dt>
            <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
              {data.health.database.fts5_available ? "Available" : "Unavailable"}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Latency</dt>
            <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
              {data.latencyMs} ms
            </dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
