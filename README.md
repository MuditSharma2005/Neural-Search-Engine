# Neural Search (MVP v0.1.0)

**Neural Search** is a privacy-first hybrid search engine that unifies **public internet search (via SearXNG)** and **local personal document search (via SQLite FTS5)** inside a responsive web application and a **Tauri v2** desktop application.

> **Core Privacy Guarantee:** Personal documents, extracted text, and your SQLite FTS5 index remain strictly on your device. Only public web queries (`Web` or `All` mode) are sent to your configured SearXNG instance, and search queries are redacted (`?q=[REDACTED]`) from application logs by default.

---

## Features

- **Unified Hybrid Search (`GET /api/search?q=...&type=all|web|personal`):** Searches public web results and local personal documents concurrently with partial-failure resilience.
- **Public Web Search (`GET /api/search/web`):** Connects to any configurable SearXNG instance, validates result URLs (`http://`/`https://` only), cleans HTML snippets, and opens links safely with `noopener noreferrer`.
- **Local Personal Document Search (`GET /api/search/personal`):** Extracts text locally from **PDF** (`PyMuPDF`), **DOCX** (`python-docx`), **TXT**, and **Markdown (`.md`)** files into SQLite FTS5 with BM25 ranking, snippets, SHA-256 duplicate/change detection, and pagination.
- **Minimalist Light/Dark UI:** Responsive web and desktop interface with **Home**, **Search Results**, **My Files**, **Settings**, and **Privacy & Data Flow** pages, keyboard shortcuts (`/` to focus, `Enter` to search, `Escape` to dismiss/clear).
- **Desktop Application (Tauri v2):** Manages a local FastAPI sidecar process on an ephemeral loopback port, persists SQLite data in OS AppData, supports native file/folder pickers, opens indexed files via the OS with strict path/index validation, and shuts down the backend process tree safely on exit.

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── adapters/
│   │   │   └── searxng_adapter.py     # Async SearXNG JSON client
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   │   ├── documents.py       # POST /index, /reindex; GET/DELETE /documents
│   │   │   │   ├── health.py          # GET /api/health, /api/v1/health, /health
│   │   │   │   ├── history.py         # GET/POST/DELETE /api/history
│   │   │   │   ├── search.py          # GET /api/search, /search/web, /search/personal
│   │   │   │   └── settings.py        # GET/PUT /api/settings
│   │   │   ├── dependencies.py        # FastAPI service dependency providers
│   │   │   └── router.py              # Aggregated API router
│   │   ├── core/
│   │   │   ├── config.py              # Pydantic Settings from environment variables
│   │   │   ├── exceptions.py          # Structured domain & HTTP exceptions
│   │   │   └── logging.py             # Logging with default ?q=[REDACTED] filter
│   │   ├── database/
│   │   │   ├── connection.py          # SQLite WAL connection & FTS5 probe
│   │   │   ├── init_db.py             # Startup schema initialization
│   │   │   └── migrations.py          # Ordered idempotent SQLite migrations
│   │   ├── models/                    # Domain dataclasses
│   │   ├── repositories/              # Parameterized SQLite & FTS5 repositories
│   │   ├── schemas/                   # Pydantic request/response schemas
│   │   ├── services/                  # Search, extraction, indexing, history, settings
│   │   └── utils/                     # Path/symlink/URL security validators
│   ├── tests/                         # Pytest suite (29 tests)
│   ├── .env.example
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── requirements-desktop.txt
│   └── run_server.py                  # Sidecar entrypoint for desktop builds
├── desktop/
│   ├── src-tauri/
│   │   ├── binaries/                  # Built PyInstaller backend sidecar binary
│   │   ├── capabilities/default.json  # Minimal Tauri v2 permissions
│   │   ├── icons/                     # Desktop PNG/ICO assets
│   │   ├── src/
│   │   │   ├── backend.rs             # Managed sidecar lifecycle & Job Object shutdown
│   │   │   ├── lib.rs                 # Tauri setup & validated open_indexed_file
│   │   │   └── main.rs
│   │   ├── Cargo.toml
│   │   └── tauri.conf.json
│   ├── package.json
│   └── README.md
├── docs/
│   ├── architecture.md                # Architecture & privacy boundaries
│   ├── release-notes.md               # v0.1.0 release notes & release checklist
│   ├── searxng-setup.md               # SearXNG connection & Docker setup guide
│   └── test-report.md                 # Phase 9 QA test report & known issues
├── frontend/
│   ├── src/
│   │   ├── components/                # Reusable UI components (common, layout, search, files, settings)
│   │   ├── context/                   # RouterContext & ThemeContext (Light/Dark/System)
│   │   ├── hooks/                     # Stateful hooks for search, files, history, settings, health
│   │   ├── pages/                     # HomePage, SearchResultsPage, MyFilesPage, SettingsPage, PrivacyPage
│   │   ├── services/                  # Typed API adapters
│   │   ├── styles/index.css           # Tailwind CSS v4 entry
│   │   ├── types/                     # TypeScript interfaces
│   │   ├── utils/tauriBridge.ts       # Tauri desktop runtime bridge
│   │   ├── App.tsx
│   │   ├── App.test.tsx               # Vitest UI & integration test suite (11 tests)
│   │   └── main.tsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

---

## Prerequisites

### For Web Development
- **Python** 3.11+ (with SQLite FTS5 enabled)
- **Node.js** 20+ and **npm**
- *(Optional, for live public web search)* **Docker** or an accessible **SearXNG** instance with JSON output enabled

### Additional Prerequisites for Desktop (Tauri) Builds on Windows
- **Rust toolchain** (`rustup`, `rustc`, `cargo`)
- **Visual Studio 2022 C++ Build Tools** (`Microsoft.VisualStudio.Workload.VCTools`)
- **Microsoft Edge WebView2** (preinstalled on Windows 10/11)

---

## Fresh Clone Installation

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

*(If building the desktop sidecar binary, also install PyInstaller: `pip install -r requirements-desktop.txt`.)*

### 2. Frontend Setup

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

### 3. Desktop Setup (Optional, for Tauri Desktop App)

```powershell
cd desktop
npm install
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `APP_NAME` | `Neural Search API` | Service display name |
| `APP_VERSION` | `0.1.0` | API version |
| `ENVIRONMENT` | `development` | Environment label |
| `LOG_LEVEL` | `INFO` | Python logging level |
| `LOG_SEARCH_QUERIES` | `false` | When `false`, `?q=` query params are redacted as `[REDACTED]` in logs |
| `API_PREFIX` | `/api/v1` | Secondary versioned prefix (routes are mounted on both `/api` and `API_PREFIX`) |
| `HOST` | `127.0.0.1` | FastAPI bind host |
| `PORT` | `8000` | FastAPI bind port |
| `DATABASE_PATH` | `data/private_search.db` | SQLite database path (relative to `backend/` unless absolute) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:1420,http://127.0.0.1:1420,tauri://localhost,http://tauri.localhost` | Comma-separated allowed origins (wildcards `*` are stripped) |
| `SEARXNG_URL` | `http://127.0.0.1:8080` | Base URL for your SearXNG instance |
| `ALLOW_LOCAL_FOLDER_INDEXING` | `false` | Keep `false` for untrusted web deployments; automatically `true` in desktop mode |
| `AUTHORIZED_INDEX_DIRS` | *(empty)* | Optional comma-separated root directories permitted for local folder path indexing |
| `MAX_DOCUMENT_SIZE_MB` | `25` | Per-document file size cap in megabytes |
| `DOCUMENT_VAULT_DIR` | `data/vault` | Local storage directory for explicitly uploaded browser files |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_APP_NAME` | `Neural Search` | Application header & page title |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Backend API base URL (overridden dynamically in Tauri desktop mode) |
| `VITE_API_PREFIX` | `/api/v1` | Backend API prefix |
| `VITE_REQUEST_TIMEOUT_MS` | `5000` | Default HTTP request timeout in milliseconds |

---

## Running the Application

### Web Mode (Two Terminals)

**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — React + Vite Frontend (`http://127.0.0.1:5173`):**
```powershell
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173` in your browser (Swagger API docs available at `http://127.0.0.1:8000/docs`).

### Desktop Mode (Tauri)

First build the FastAPI sidecar (once, or whenever `backend/` changes — see **Desktop Build Instructions** below), then run:

```powershell
cd desktop
npm run dev
```

Or run the compiled release executable directly:

```powershell
.\desktop\src-tauri\target\release\neural-search.exe
```

---

## SearXNG Configuration

Neural Search queries a configurable SearXNG instance for public internet search. SearXNG acts as a metasearch proxy and forwards web queries to its enabled upstream engines; personal documents are never sent to SearXNG.

1. Ensure `json` is enabled in your SearXNG `settings.yml` (JSON output is disabled by default in SearXNG):

```yaml
use_default_settings: true
search:
  formats:
    - html
    - json
```

2. Run SearXNG locally via Docker (full instructions in [docs/searxng-setup.md](docs/searxng-setup.md)):

```powershell
docker run --rm -d --name neural-search-searxng -p 127.0.0.1:8080:8080 -v "${PWD}\searxng-config:/etc/searxng" ghcr.io/searxng/searxng:latest
```

3. Set `SEARXNG_URL` in `backend/.env` or update it directly in the **Settings** page inside the app.

---

## Build Instructions

### Frontend Production Build

```powershell
cd frontend
npm run build
```

### Desktop Sidecar & Tauri Release Build

1. Build the standalone FastAPI sidecar binary into `desktop/src-tauri/binaries/`:

```powershell
cd backend
.\.venv\Scripts\pip.exe install -r requirements-desktop.txt
.\.venv\Scripts\pyinstaller.exe --noconfirm --clean --onefile --name "private-search-backend-x86_64-pc-windows-msvc" --distpath "..\desktop\src-tauri\binaries" --workpath "build\pyinstaller" --specpath "build" --paths "." --hidden-import "uvicorn.logging" --hidden-import "uvicorn.loops" --hidden-import "uvicorn.loops.auto" --hidden-import "uvicorn.protocols" --hidden-import "uvicorn.protocols.http" --hidden-import "uvicorn.protocols.http.auto" --hidden-import "uvicorn.lifespan" --hidden-import "uvicorn.lifespan.on" --collect-all "pymupdf" --collect-all "docx" run_server.py
```

2. Build the Tauri desktop executable (and NSIS installer):

```powershell
cd desktop
npm run build
```

Output executable: `desktop/src-tauri/target/release/neural-search.exe`

---

## Testing Commands

### Backend (`pytest` — 29 tests)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

### Frontend (`vitest` — 11 tests)
```powershell
cd frontend
npm test
```

### Desktop Rust (`cargo test` — 2 tests)
```powershell
cd desktop\src-tauri
cargo test
```

Full Phase 9 QA report: [docs/test-report.md](docs/test-report.md).

---

## Known Limitations

- **SearXNG Dependency for Web Search:** Public web search requires a running SearXNG instance with `json` format enabled. When SearXNG is unreachable, `All` mode returns personal results alongside a `web_search_connection_error` notice, and `Web` mode returns HTTP `502`.
- **Browser Filesystem Access:** Browsers cannot freely scan local directories. Web mode uses explicit browser file selection, while native folder scanning and OS default-app opening (`open_indexed_file`) require the Tauri desktop application.
- **No OCR for Scanned PDFs:** Image-only scanned PDFs without embedded text yield empty text (OCR is outside MVP scope per the PRD).
- **Windows NSIS Bundler File Lock:** On hosts with active real-time antivirus scanning, `makensis` during `tauri build` can occasionally hit `os error 32`; `npx tauri build --no-bundle` builds `neural-search.exe` reliably.
- **Screenshots:** UI screenshots are omitted in this headless CLI release (`docs/screenshots` not bundled).

---

## Release Notes & Checklist

See [docs/release-notes.md](docs/release-notes.md) for the `v0.1.0` MVP release notes and release verification checklist.
