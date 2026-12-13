# Connecting SearXNG for Web Search

Neural Search uses **SearXNG** as a configurable metasearch layer for public internet queries.

## Privacy & Data-Flow Notice

- **What is sent externally:** Only your web search query string (`q`), page number, and safe-search setting are sent to the configured `SEARXNG_URL`. SearXNG then forwards the query to its enabled upstream search engines (such as DuckDuckGo, Startpage, Wikipedia, etc.), which may process the query according to their policies.
- **What stays strictly local:** Personal documents, file paths, extracted file text, and your SQLite FTS5 index are **never** transmitted to SearXNG or any external provider.

---

## Option 1: Run SearXNG Locally with Docker

1. Create a local config folder (e.g. `searxng-config/settings.yml`) and **enable JSON format** (SearXNG disables JSON output by default):

```yaml
use_default_settings: true

server:
  secret_key: "replace-with-a-random-local-secret-key"
  limiter: false

search:
  formats:
    - html
    - json
```

2. Start SearXNG on port `8080`:

```powershell
docker run --rm -d `
  --name neural-search-searxng `
  -p 127.0.0.1:8080:8080 `
  -v "${PWD}\searxng-config:/etc/searxng" `
  ghcr.io/searxng/searxng:latest
```

3. Verify SearXNG JSON search responds:

```powershell
curl "http://127.0.0.1:8080/search?q=privacy&format=json"
```

---

## Option 2: Connect an Existing Private / Self-Hosted SearXNG Instance

1. Ensure the target SearXNG instance allows `format=json` under `search.formats` in its `settings.yml`.
2. Set `SEARXNG_URL` in `backend/.env`:

```ini
SEARXNG_URL=http://127.0.0.1:8080
```

Or update the **SearXNG instance URL** directly in the Neural Search **Settings** page (`PUT /api/settings`).

---

## Option 3: Native Windows Python (Without Docker or WSL)

If Docker/WSL are unavailable on Windows:

1. Download SearXNG (`https://github.com/searxng/searxng/archive/refs/heads/master.zip`) and install `requirements.txt` into a dedicated Python virtual environment.
2. Create `searx/version_frozen.py` with version constants (if `git` is not installed) and guard `import pwd` in `searx/valkeydb.py` with `try / except ImportError`.
3. Create `settings.yml` with `bind_address: "127.0.0.1"`, `port: 8080`, `limiter: false`, and `search.formats: [html, json]`.
4. Launch `python -m searx.webapp` with `SEARXNG_SETTINGS_PATH` pointing to `settings.yml` (or run `%LOCALAPPDATA%\PrivateSearch\searxng\start-searxng.ps1` if configured locally).

## Troubleshooting

- **HTTP 502 (`web_search_connection_error`)**: No SearXNG instance is reachable at `SEARXNG_URL`. Start your container or verify the configured URL.
- **HTTP 502 (`searxng_json_disabled`)**: SearXNG returned `403 Forbidden` because `json` is missing from `search.formats` in SearXNG's `settings.yml`.
- **HTTP 504 (`web_search_timeout`)**: SearXNG or its upstream engines exceeded `request_timeout_ms` (adjustable in **Settings**).
