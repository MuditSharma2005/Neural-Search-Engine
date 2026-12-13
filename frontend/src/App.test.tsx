import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const HEALTH_OK_PAYLOAD = {
  status: "ok",
  service: "Neural Search API",
  version: "0.1.0",
  environment: "development",
  timestamp: "2026-12-05T14:30:00Z",
  database: {
    connected: true,
    engine: "sqlite",
    sqlite_version: "3.49.1",
    fts5_available: true,
    error: null,
  },
};

function mockApiFetch(overrides?: {
  unifiedResponse?: (url: string) => Response;
  filesResponse?: () => Response;
  deleteIndexResponse?: Response;
}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? "GET";

    if (url.endsWith("/api/v1/health")) {
      return jsonResponse(HEALTH_OK_PAYLOAD);
    }
    if (url.includes("/api/v1/search")) {
      if (overrides?.unifiedResponse) {
        return overrides.unifiedResponse(url);
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    }
    if (url.endsWith("/api/v1/documents/index") && method === "DELETE") {
      return (
        overrides?.deleteIndexResponse ??
        jsonResponse({ cleared_documents: 2, message: "Local index cleared." })
      );
    }
    if (url.includes("/api/v1/documents")) {
      if (overrides?.filesResponse) {
        return overrides.filesResponse();
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    }
    return jsonResponse({ detail: "Not Found" }, 404);
  });
}

describe("Neural Search Frontend", () => {
  it("renders Home page with search controls, privacy tagline, and live backend indicator", async () => {
    mockApiFetch();
    render(<App />);

    expect(screen.getByRole("heading", { name: "Neural Search" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search query" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Web" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Personal" })).toBeInTheDocument();
    expect(screen.getByText(/Your personal files stay on your device/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Local API ready")).toBeInTheDocument();
    });
  });

  it("navigates from Home to Search Results via /api/v1/search, renders Web and Personal cards, and switches tabs", async () => {
    mockApiFetch({
      unifiedResponse: (url) => {
        const parsed = new URL(url);
        const searchType = parsed.searchParams.get("type") ?? "all";
        const includeWeb = searchType === "all" || searchType === "web";
        const includePersonal = searchType === "all" || searchType === "personal";

        return jsonResponse({
          query: "sqlite fts5",
          search_type: searchType,
          page: 1,
          limit: 20,
          duration_ms: 42,
          total_web_results: includeWeb ? 1 : 0,
          total_personal_results: includePersonal ? 1 : 0,
          total_results: (includeWeb ? 1 : 0) + (includePersonal ? 1 : 0),
          source_errors: [],
          privacy_notice: includeWeb
            ? "SearXNG acts as a metasearch layer and forwards web queries to its configured upstream search engines."
            : null,
          web_results: includeWeb
            ? [
                {
                  id: "w1",
                  title: "SQLite FTS5 Extension Docs",
                  url: "https://sqlite.org/fts5.html",
                  domain: "sqlite.org",
                  description: "Full-text search virtual table module in SQLite.",
                  engine: "duckduckgo",
                  source: "web",
                },
              ]
            : [],
          personal_results: includePersonal
            ? [
                {
                  id: "p1",
                  document_id: "doc-1",
                  file_name: "architecture-notes.md",
                  file_path: "D:\\Notes\\architecture-notes.md",
                  file_type: "md",
                  file_size: 1024,
                  snippet: "Use SQLite FTS5 with bm25 ranking for local notes.",
                  score: 1.5,
                  modified_at: "2026-12-01T10:00:00Z",
                  indexed_at: "2026-12-01T10:00:00Z",
                  source: "personal",
                },
              ]
            : [],
        });
      },
    });

    render(<App />);

    const input = screen.getByRole("searchbox", { name: "Search query" });
    fireEvent.change(input, { target: { value: "sqlite fts5" } });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.getByText("SQLite FTS5 Extension Docs")).toBeInTheDocument();
    });
    expect(screen.getByText("architecture-notes.md")).toBeInTheDocument();
    expect(screen.getByText("Personal Files (1)")).toBeInTheDocument();
    expect(screen.getByText("Web Results (1)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Personal/i }));
    await waitFor(() => {
      expect(screen.queryByText("Web Results (1)")).not.toBeInTheDocument();
    });
    expect(screen.getByText("architecture-notes.md")).toBeInTheDocument();
  });

  it("renders partial source failure alongside successful personal results in All mode", async () => {
    mockApiFetch({
      unifiedResponse: () =>
        jsonResponse({
          query: "roadmap",
          search_type: "all",
          page: 1,
          limit: 20,
          duration_ms: 15,
          total_web_results: 0,
          total_personal_results: 1,
          total_results: 1,
          web_results: [],
          personal_results: [
            {
              id: "doc-9",
              document_id: "doc-9",
              file_name: "roadmap.md",
              file_path: "D:\\Notes\\roadmap.md",
              file_type: "md",
              file_size: 1024,
              snippet: "Hybrid search roadmap stored locally.",
              score: 1.42,
              modified_at: "2026-12-05T12:00:00Z",
              indexed_at: "2026-12-05T12:05:00Z",
              source: "personal",
            },
          ],
          source_errors: [
            {
              source: "web",
              code: "web_search_connection_error",
              message: "Unable to connect to SearXNG at http://127.0.0.1:8080.",
            },
          ],
          privacy_notice: null,
        }),
    });

    render(<App />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "roadmap" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.getByText("roadmap.md")).toBeInTheDocument();
    });
    expect(screen.getByText("Web Search Unavailable")).toBeInTheDocument();
    expect(screen.getByText(/Unable to connect to SearXNG/i)).toBeInTheDocument();
  });

  it("supports Escape to dismiss suggestions first and clear search input second", async () => {
    window.localStorage.setItem(
      "neural_search.recent_searches",
      JSON.stringify([
        {
          id: "hist-1",
          query: "sqlite fts5",
          mode: "all",
          searchedAt: "2026-12-05T12:00:00Z",
        },
      ])
    );

    mockApiFetch();
    render(<App />);

    const input = screen.getByRole("searchbox", { name: "Search query" });
    await waitFor(() => {
      expect(screen.getByText("sqlite fts5")).toBeInTheDocument();
    });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "sql" } });
    expect(screen.getByRole("listbox", { name: "Search suggestions" })).toBeInTheDocument();

    // First Escape dismisses suggestions dropdown
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox", { name: "Search suggestions" })).not.toBeInTheDocument();
    expect(input).toHaveValue("sql");

    // Second Escape clears the query
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
  });

  it("handles Search API error gracefully and blocks unsafe URLs in Web mode", async () => {
    mockApiFetch({
      unifiedResponse: (url) => {
        if (url.includes("q=broken")) {
          return jsonResponse({ detail: "Not Found" }, 404);
        }
        return jsonResponse({
          query: "fastapi",
          search_type: "web",
          page: 1,
          limit: 20,
          duration_ms: 85,
          total_web_results: 2,
          total_personal_results: 0,
          total_results: 2,
          source_errors: [],
          privacy_notice:
            "SearXNG acts as a metasearch layer and forwards web queries to its configured upstream search engines.",
          web_results: [
            {
              id: "r1",
              title: "FastAPI Documentation",
              url: "https://fastapi.tiangolo.com/",
              description: "Modern Python web framework.",
              domain: "fastapi.tiangolo.com",
              engine: "duckduckgo",
              source: "web",
            },
            {
              id: "r2",
              title: "Blocked Bad Link",
              url: "javascript:alert(1)",
              description: "Should not render as anchor.",
              domain: "invalid",
              engine: "test",
              source: "web",
            },
          ],
          personal_results: [],
        });
      },
    });

    render(<App />);
    fireEvent.click(screen.getByRole("radio", { name: "Web" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "fastapi" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.getByText("FastAPI Documentation")).toBeInTheDocument();
    });

    const safeLink = screen.getByRole("link", { name: "FastAPI Documentation" });
    expect(safeLink).toHaveAttribute("target", "_blank");
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("(Unsafe URL blocked)")).toBeInTheDocument();
  });

  it("renders My Files page, filters documents, and supports reindex/remove controls", async () => {
    mockApiFetch({
      filesResponse: () =>
        jsonResponse({
          total: 2,
          total_size_bytes: 20480,
          documents: [
            {
              id: "doc-1",
              file_name: "thesis.pdf",
              file_path: "D:\\Docs\\thesis.pdf",
              file_type: "pdf",
              file_size: 16384,
              indexed_at: "2026-12-05T12:00:00Z",
              modified_at: "2026-12-04T12:00:00Z",
              content_hash: "hash1",
              indexing_status: "indexed",
              error_message: null,
            },
            {
              id: "doc-2",
              file_name: "todo.md",
              file_path: "D:\\Docs\\todo.md",
              file_type: "md",
              file_size: 4096,
              indexed_at: "2026-12-05T12:00:00Z",
              modified_at: "2026-12-05T12:00:00Z",
              content_hash: "hash2",
              indexing_status: "pending",
              error_message: null,
            },
          ],
        }),
    });

    render(<App />);

    fireEvent.click(screen.getAllByRole("button", { name: "My Files" })[0]);

    await waitFor(() => {
      expect(screen.getByText("thesis.pdf")).toBeInTheDocument();
    });
    expect(screen.getByText("todo.md")).toBeInTheDocument();
    expect(screen.getByText("Indexed")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "PDF" }));
    expect(screen.getByText("thesis.pdf")).toBeInTheDocument();
    expect(screen.queryByText("todo.md")).not.toBeInTheDocument();
  });

  it("supports theme switching, history toggle, and clear-index confirmation on Settings page", async () => {
    mockApiFetch();
    render(<App />);

    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);

    expect(screen.getByRole("heading", { name: /Settings & Privacy/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    const historySwitch = screen.getByRole("switch", { name: "Toggle local search history" });
    expect(historySwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(historySwitch);
    expect(historySwitch).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByRole("button", { name: "Clear Local Index" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear Index" }));

    await waitFor(() => {
      expect(screen.getByText("Local index cleared.")).toBeInTheDocument();
    });
  });

  it("supports individual history deletion, provider settings save, and Privacy page sections", async () => {
    window.localStorage.setItem(
      "neural_search.recent_searches",
      JSON.stringify([
        { id: "h1", query: "alpha query", mode: "all", searchedAt: "2026-12-05T12:00:00Z" },
        { id: "h2", query: "beta query", mode: "web", searchedAt: "2026-12-05T12:01:00Z" },
      ])
    );

    const putPayloads: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.endsWith("/api/v1/history") && method === "GET") {
        return jsonResponse({
          items: [
            { id: "h1", query: "alpha query", search_type: "all", searched_at: "2026-12-05T12:00:00Z" },
            { id: "h2", query: "beta query", search_type: "web", searched_at: "2026-12-05T12:01:00Z" },
          ],
          total: 2,
        });
      }
      if (url.endsWith("/api/v1/settings") && method === "PUT") {
        putPayloads.push(String(init?.body ?? ""));
        return jsonResponse(JSON.parse(String(init?.body ?? "{}")));
      }
      if (url.endsWith("/api/v1/settings") && method === "GET") {
        return jsonResponse({
          history_enabled: true,
          searxng_url: "http://127.0.0.1:8080",
          safe_search: "moderate",
          request_timeout_ms: 5000,
          theme: "system",
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);
    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);

    await waitFor(() => {
      expect(screen.getByText("alpha query")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: 'Delete history item "alpha query"' }));
    await waitFor(() => {
      expect(screen.queryByText("alpha query")).not.toBeInTheDocument();
    });
    expect(screen.getByText("beta query")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("SearXNG instance URL"), {
      target: { value: "https://searx.local.test" },
    });
    fireEvent.change(screen.getByLabelText("Request timeout in milliseconds"), {
      target: { value: "9000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Provider Settings" }));

    await waitFor(() => {
      expect(screen.getByText(/Settings saved and synced with backend/i)).toBeInTheDocument();
    });
    expect(putPayloads.some((p) => p.includes("https://searx.local.test"))).toBe(true);

    // Navigate to dedicated Privacy page
    fireEvent.click(screen.getAllByRole("button", { name: "Privacy" })[0]);
    expect(screen.getByRole("heading", { name: /Privacy & Data Flow/i })).toBeInTheDocument();
    expect(screen.getByText(/1\. What Stays Strictly Local/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. What Is Sent to the Configured Provider/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. What Is Stored Locally/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. How to Delete Your Information/i)).toBeInTheDocument();
  });

  it("renders loading skeletons, empty results state, network error retry, and responsive navigation", async () => {
    let resolveSearch!: (value: Response) => void;
    let searchCallCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.includes("/api/v1/search")) {
        searchCallCount += 1;
        if (searchCallCount === 1) {
          return new Promise<Response>((resolve) => {
            resolveSearch = resolve;
          });
        }
        if (searchCallCount === 2) {
          throw new TypeError("Network error");
        }
        return jsonResponse({
          query: "zero-hits",
          search_type: "all",
          page: 1,
          limit: 20,
          duration_ms: 4,
          total_web_results: 0,
          total_personal_results: 0,
          total_results: 0,
          web_results: [],
          personal_results: [],
          source_errors: [],
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);

    // Both desktop and mobile responsive navigation landmarks exist
    expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();

    // 1. Trigger search and verify separate loading skeletons
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "zero-hits" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Searching Personal Files...")).toBeInTheDocument();
    expect(screen.getByText("Searching Public Web...")).toBeInTheDocument();

    // Resolve first call with empty results
    resolveSearch(
      jsonResponse({
        query: "zero-hits",
        search_type: "all",
        page: 1,
        limit: 20,
        duration_ms: 5,
        total_web_results: 0,
        total_personal_results: 0,
        total_results: 0,
        web_results: [],
        personal_results: [],
        source_errors: [],
      })
    );

    await waitFor(() => {
      expect(screen.getByText('No results for "zero-hits"')).toBeInTheDocument();
    });

    // 2. Switch to Web tab (triggers 2nd call -> network error -> Retry -> 3rd call succeeds)
    fireEvent.click(screen.getByRole("tab", { name: /^Web/i }));
    await waitFor(() => {
      expect(screen.getByText("Search Request Failed")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText('No results for "zero-hits"')).toBeInTheDocument();
    });
  });

  it("does not record new searches when history is disabled", async () => {
    mockApiFetch();
    render(<App />);

    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);
    const toggle = screen.getByRole("switch", { name: "Toggle local search history" });
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(screen.getByText(/Preferences saved locally/i)).toBeInTheDocument();
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getAllByRole("button", { name: "Search" })[0]);
    expect(screen.getByText(/Search history is disabled in Settings/i)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "private-no-history" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/search");
    });
    expect(window.localStorage.getItem("neural_search.recent_searches")).toBeNull();
  });

  it("detects Tauri desktop runtime and switches My Files to native file/folder pickers", async () => {
    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: vi.fn().mockResolvedValue({
        baseUrl: "http://127.0.0.1:49152",
        appDataDir: "C:\\Users\\Test\\AppData\\Roaming\\com.privatesearch.desktop",
        databasePath: "C:\\Users\\Test\\AppData\\Roaming\\com.privatesearch.desktop\\private_search.db",
        isDesktop: true,
      }),
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith("http://127.0.0.1:49152/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.startsWith("http://127.0.0.1:49152/api/v1/documents")) {
        return jsonResponse({ documents: [], total: 0, total_size_bytes: 0 });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Local API ready")).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:49152/api/v1/health",
      expect.anything()
    );

    fireEvent.click(screen.getAllByRole("button", { name: "My Files" })[0]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Select Native Files" })).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Select Native Folder" })).toBeInTheDocument();
  });

  it("opens web results inside the in-app child webview when in desktop mode and closes on Back to Results", async () => {
    const invokeMock = vi.fn().mockImplementation(async (cmd: string) => {
      if (cmd === "get_backend_config") {
        return {
          baseUrl: "http://127.0.0.1:49153",
          appDataDir: "C:\\Users\\Test\\AppData\\Roaming\\com.privatesearch.desktop",
          databasePath: "C:\\Users\\Test\\AppData\\Roaming\\com.privatesearch.desktop\\private_search.db",
          isDesktop: true,
        };
      }
      return undefined;
    });

    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: invokeMock,
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.includes("/api/v1/search")) {
        return jsonResponse({
          query: "python",
          search_type: "web",
          page: 1,
          limit: 20,
          duration_ms: 20,
          total_web_results: 1,
          total_personal_results: 0,
          total_results: 1,
          source_errors: [],
          web_results: [
            {
              id: "py1",
              title: "Welcome to Python.org",
              url: "https://www.python.org/",
              domain: "www.python.org",
              description: "Official Python website.",
              engine: "duckduckgo",
              source: "web",
            },
          ],
          personal_results: [],
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Local API ready")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("radio", { name: "Web" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "python" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    const link = await screen.findByRole("link", { name: "Welcome to Python.org" });
    fireEvent.click(link);

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith(
        "open_in_app_url",
        { url: "https://www.python.org/", topOffsetPx: 56 },
        undefined
      );
    });

    const backButton = await screen.findByRole("button", { name: /Back to Results/i });
    expect(screen.getByRole("button", { name: /External/i })).toBeInTheDocument();

    fireEvent.click(backButton);
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith("close_in_app_url", {}, undefined);
    });
  });

  it("opens web results in an embedded iframe viewer in browser mode and returns to results", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.includes("/api/v1/search")) {
        return jsonResponse({
          query: "python",
          search_type: "web",
          page: 1,
          limit: 20,
          duration_ms: 20,
          total_web_results: 1,
          total_personal_results: 0,
          total_results: 1,
          source_errors: [],
          web_results: [
            {
              id: "py1",
              title: "Welcome to Python.org",
              url: "https://www.python.org/",
              domain: "www.python.org",
              description: "Official Python website.",
              engine: "duckduckgo",
              source: "web",
            },
          ],
          personal_results: [],
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Local API ready")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("radio", { name: "Web" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "python" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    const link = await screen.findByRole("link", { name: "Welcome to Python.org" });
    expect(link).toHaveAttribute("href", "https://www.python.org/");
    expect(link).toHaveAttribute("target", "_blank");

    fireEvent.click(screen.getByRole("button", { name: /Preview Welcome to Python\.org inside app/i }));

    const frame = await screen.findByTitle("Welcome to Python.org");
    expect(frame).toHaveAttribute("src", "https://www.python.org/");
    expect(screen.getByRole("link", { name: /Open in New Tab/i })).toHaveAttribute(
      "href",
      "https://www.python.org/"
    );

    fireEvent.click(screen.getByRole("button", { name: /Back to Results/i }));
    await waitFor(() => {
      expect(screen.queryByTitle("Welcome to Python.org")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Welcome to Python.org" })).toBeInTheDocument();
  });

  it("debounces Google-style autocomplete after 2+ chars, supports keyboard navigation, history removal, and offline fallback", async () => {
    window.localStorage.setItem(
      "neural_search.recent_searches",
      JSON.stringify([
        {
          id: "hist-ai",
          query: "artificial intelligence",
          mode: "all",
          searchedAt: "2026-12-06T12:00:00Z",
        },
      ])
    );

    const autocompleteUrls: string[] = [];
    const searchUrls: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.includes("/api/v1/search/autocomplete")) {
        autocompleteUrls.push(url);
        if (url.includes("q=fail")) {
          return jsonResponse({ detail: "Upstream failed" }, 502);
        }
        return jsonResponse({
          query: "artif",
          search_type: "all",
          total_suggestions: 3,
          web_source_status: "ok",
          duration_ms: 15,
          suggestions: [
            {
              id: "hist-ai",
              text: "artificial intelligence",
              category: "history",
              sub_label: "Recent · all",
              history_id: "hist-ai",
              score: 120,
            },
            {
              id: "pers-ai",
              text: "Artificial Intelligence applications",
              category: "personal",
              sub_label: "Local PDF · ai-notes.pdf",
              document_id: "doc-ai",
              file_name: "ai-notes.pdf",
              file_type: "pdf",
              score: 105,
            },
            {
              id: "web-ai",
              text: "artificial intelligence in healthcare",
              category: "web",
              sub_label: "Web suggestion",
              score: 95,
            },
          ],
        });
      }
      if (url.includes("/api/v1/search")) {
        searchUrls.push(url);
        const qParam = new URL(url).searchParams.get("q") ?? "";
        return jsonResponse({
          query: qParam,
          search_type: "all",
          page: 1,
          limit: 20,
          duration_ms: 18,
          total_web_results: 1,
          total_personal_results: 0,
          total_results: 1,
          source_errors: [],
          web_results: [
            {
              id: "w1",
              title: `Result for ${qParam}`,
              url: "https://example.org/ai",
              domain: "example.org",
              description: "Test result.",
              engine: "google",
              source: "web",
            },
          ],
          personal_results: [],
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);
    const input = screen.getByRole("searchbox", { name: "Search query" });

    // 1. Wait for initial history load before testing debounce
    await waitFor(() => {
      expect(screen.getByText("artificial intelligence")).toBeInTheDocument();
    });

    // 2. Single character should not open dropdown or hit autocomplete API
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "a" } });
    expect(screen.queryByRole("listbox", { name: "Search suggestions" })).not.toBeInTheDocument();
    expect(autocompleteUrls).toHaveLength(0);

    // 3. Rapid keystrokes debounce cleanly (~300ms) into a single request for "artif"
    fireEvent.change(input, { target: { value: "ar" } });
    fireEvent.change(input, { target: { value: "art" } });
    fireEvent.change(input, { target: { value: "artif" } });

    await waitFor(
      () => {
        expect(screen.getByText("in healthcare", { exact: false })).toBeInTheDocument();
      },
      { timeout: 1500 }
    );
    expect(autocompleteUrls).toHaveLength(1);
    expect(autocompleteUrls[0]).toContain("q=artif");

    // 4. All three suggestion categories render with badges & remove history button
    const listbox = screen.getByRole("listbox", { name: "Search suggestions" });
    expect(within(listbox).getByText("History")).toBeInTheDocument();
    expect(within(listbox).getByText("PDF")).toBeInTheDocument();
    expect(within(listbox).getByText("Web")).toBeInTheDocument();

    // 5. Remove history suggestion directly from dropdown without submitting search
    const removeHistoryBtn = within(listbox).getByRole("button", {
      name: /Remove "artificial intelligence" from search history/i,
    });
    fireEvent.click(removeHistoryBtn);
    await waitFor(() => {
      expect(
        within(screen.getByRole("listbox", { name: "Search suggestions" })).queryByRole("button", {
          name: /Remove "artificial intelligence" from search history/i,
        })
      ).not.toBeInTheDocument();
    });
    expect(searchUrls).toHaveLength(0);

    // 6. Keyboard navigation (ArrowDown -> ArrowDown -> ArrowUp) + Enter submits highlighted item
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    const form = screen.getByRole("search");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(searchUrls.some((u) => u.includes("Artificial+Intelligence+applications"))).toBe(true);
    });

    // 7. External autocomplete failure does not break typing/submitting normal search
    const compactInput = screen.getByRole("searchbox", { name: "Search query" });
    fireEvent.focus(compactInput);
    fireEvent.change(compactInput, { target: { value: "failover" } });
    await waitFor(
      () => {
        expect(autocompleteUrls.some((u) => u.includes("q=failover"))).toBe(true);
      },
      { timeout: 1500 }
    );
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() => {
      expect(searchUrls.some((u) => u.includes("q=failover"))).toBe(true);
    });
  });

  it("renders WeatherCard with current, hourly, 7-day forecast, Open-Meteo attribution, unit switching, and refresh", async () => {
    window.localStorage.removeItem("neural_search.weather_unit");
    const weatherPayload = (tempC: number) => ({
      provider: "Open-Meteo",
      attribution_url: "https://open-meteo.com/",
      location: {
        name: "Jaipur",
        admin1: "Rajasthan",
        country: "India",
        display_name: "Jaipur, Rajasthan, India",
        latitude: 26.92,
        longitude: 75.79,
        timezone: "Asia/Kolkata",
        source: "query",
      },
      query_context: {
        timeframe: "current",
        focus_metric: "general",
        location_explicit: true,
      },
      current: {
        time: "2026-12-12T11:30",
        temperature_c: tempC,
        apparent_temperature_c: tempC + 0.1,
        temp_min_c: 12.0,
        temp_max_c: 25.0,
        humidity_percent: 56,
        precipitation_mm: 0.2,
        rain_mm: 0.2,
        precipitation_probability: 30,
        wind_speed_kmh: 10.0,
        wind_direction_deg: 315,
        wind_compass: "NW",
        weather_code: 51,
        condition: "Light drizzle",
        icon: "drizzle",
        is_day: true,
      },
      hourly: [
        {
          time: "2026-12-12T11:00",
          temperature_c: tempC,
          precipitation_probability: 30,
          precipitation_mm: 0.2,
          weather_code: 51,
          condition: "Light drizzle",
          icon: "drizzle",
          is_day: true,
        },
        {
          time: "2026-12-12T12:00",
          temperature_c: 23.4,
          precipitation_probability: 15,
          precipitation_mm: 0.0,
          weather_code: 1,
          condition: "Mainly clear",
          icon: "partly-cloudy",
          is_day: true,
        },
      ],
      daily: [
        {
          date: "2026-12-12",
          temp_min_c: 12.0,
          temp_max_c: 25.0,
          precipitation_sum_mm: 0.2,
          precipitation_probability_max: 35,
          weather_code: 51,
          condition: "Light drizzle",
          icon: "drizzle",
        },
        {
          date: "2026-12-13",
          temp_min_c: 13.0,
          temp_max_c: 26.0,
          precipitation_sum_mm: 0.0,
          precipitation_probability_max: 10,
          weather_code: 0,
          condition: "Clear sky",
          icon: "clear",
        },
      ],
      cached: false,
      fetched_at: "2026-12-12T06:00:00Z",
      duration_ms: 42,
    });

    let refreshCalled = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/health")) {
        return jsonResponse(HEALTH_OK_PAYLOAD);
      }
      if (url.includes("/api/v1/weather?")) {
        if (url.includes("refresh=true")) {
          refreshCalled = true;
          return jsonResponse(weatherPayload(24.0));
        }
        return jsonResponse(weatherPayload(22.0));
      }
      if (url.includes("/api/v1/search?")) {
        return jsonResponse({
          query: "Weather in Jaipur",
          search_type: "all",
          page: 1,
          limit: 20,
          duration_ms: 55,
          total_web_results: 0,
          total_personal_results: 0,
          total_results: 0,
          source_errors: [],
          web_results: [],
          personal_results: [],
          weather: weatherPayload(22.0),
        });
      }
      return jsonResponse({ detail: "Not Found" }, 404);
    });

    render(<App />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
      target: { value: "Weather in Jaipur" },
    });
    fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

    const weatherSection = await screen.findByRole("region", { name: "Weather forecast" });
    expect(within(weatherSection).getByText("Jaipur, Rajasthan, India")).toBeInTheDocument();
    expect(within(weatherSection).getAllByText("22°C").length).toBeGreaterThanOrEqual(1);
    expect(within(weatherSection).getByText("56%")).toBeInTheDocument();
    expect(within(weatherSection).getByText("Hourly Forecast")).toBeInTheDocument();
    expect(within(weatherSection).getByText("7-Day Forecast")).toBeInTheDocument();
    expect(within(weatherSection).getByRole("link", { name: "Open-Meteo" })).toHaveAttribute(
      "href",
      "https://open-meteo.com/"
    );

    // Switch Celsius -> Fahrenheit
    fireEvent.click(within(weatherSection).getByRole("radio", { name: "°F" }));
    expect(within(weatherSection).getAllByText("72°F").length).toBeGreaterThanOrEqual(1);
    expect(within(weatherSection).getByText(/6\.2 mph/)).toBeInTheDocument();

    // Refresh weather updates live value
    fireEvent.click(within(weatherSection).getByRole("button", { name: "Refresh weather" }));
    await waitFor(() => {
      expect(refreshCalled).toBe(true);
    });
    expect(within(weatherSection).getAllByText("75°F").length).toBeGreaterThanOrEqual(1);
  });

  it("handles locationless weather queries across browser geolocation grant, denial, and manual fallback", async () => {
    const londonWeather = {
      provider: "Open-Meteo",
      attribution_url: "https://open-meteo.com/",
      location: {
        name: "London",
        admin1: "England",
        country: "United Kingdom",
        display_name: "London, England, United Kingdom",
        latitude: 51.51,
        longitude: -0.13,
        timezone: "Europe/London",
        source: "manual",
      },
      query_context: {
        timeframe: "today",
        focus_metric: "rain",
        location_explicit: false,
      },
      current: {
        time: "2026-12-12T06:00",
        temperature_c: 9.0,
        apparent_temperature_c: 7.2,
        temp_min_c: 5.0,
        temp_max_c: 11.0,
        humidity_percent: 82,
        precipitation_mm: 1.4,
        rain_mm: 1.4,
        precipitation_probability: 70,
        wind_speed_kmh: 18.0,
        wind_direction_deg: 230,
        wind_compass: "SW",
        weather_code: 61,
        condition: "Slight rain",
        icon: "rain",
        is_day: false,
      },
      hourly: [],
      daily: [],
      cached: false,
      fetched_at: "2026-12-12T06:00:00Z",
      duration_ms: 30,
    };

    const originalGeolocation = navigator.geolocation;
    let shouldGrantGeo = false;

    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (
          success: PositionCallback,
          error?: PositionErrorCallback
        ) => {
          if (shouldGrantGeo) {
            success({
              coords: {
                latitude: 26.9124,
                longitude: 75.7873,
                accuracy: 100,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            });
          } else if (error) {
            error({
              code: 1,
              message: "User denied Geolocation",
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            });
          }
        },
      },
    });

    try {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.endsWith("/api/v1/health")) {
          return jsonResponse(HEALTH_OK_PAYLOAD);
        }
        if (url.includes("/api/v1/weather/locations")) {
          return jsonResponse({ query: "London", locations: [] });
        }
        if (url.includes("/api/v1/weather?")) {
          if (url.includes("lat=26.9124")) {
            return jsonResponse({
              ...londonWeather,
              location: {
                ...londonWeather.location,
                name: "Current Location",
                display_name: "Current Location",
                source: "geolocation",
              },
            });
          }
          return jsonResponse(londonWeather);
        }
        if (url.includes("/api/v1/search?")) {
          return jsonResponse({
            query: "Is it going to rain today?",
            search_type: "all",
            page: 1,
            limit: 20,
            duration_ms: 15,
            total_web_results: 0,
            total_personal_results: 0,
            total_results: 0,
            source_errors: [],
            web_results: [],
            personal_results: [],
            weather_prompt: {
              detected: true,
              timeframe: "today",
              focus_metric: "rain",
              needs_location: true,
            },
          });
        }
        return jsonResponse({ detail: "Not Found" }, 404);
      });

      render(<App />);
      fireEvent.change(screen.getByRole("searchbox", { name: "Search query" }), {
        target: { value: "Is it going to rain today?" },
      });
      fireEvent.click(within(screen.getByRole("search")).getByRole("button", { name: "Search" }));

      // 1. Geolocation denied -> shows manual fallback input
      const locationInput = await screen.findByLabelText("Weather location input");
      expect(
        screen.getByText(/Location permission was not granted or is unavailable/i)
      ).toBeInTheDocument();

      // 2. Manual city submission displays weather without restarting search
      fireEvent.change(locationInput, { target: { value: "London" } });
      fireEvent.click(screen.getByRole("button", { name: "Get Weather" }));
      expect(await screen.findByText("London, England, United Kingdom")).toBeInTheDocument();

      // 3. Geolocation granted fetches coordinates cleanly when clicking Use My Location
      shouldGrantGeo = true;
      fireEvent.click(screen.getByRole("button", { name: "Use My Location" }));
      expect(await screen.findByText("Current Location")).toBeInTheDocument();
      // Coordinates must never be saved into localStorage
      expect(window.localStorage.getItem("neural_search.recent_searches") ?? "").not.toContain(
        "26.9124"
      );
    } finally {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: originalGeolocation,
      });
    }
  });
});
