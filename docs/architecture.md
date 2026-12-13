# Neural Search — Architecture Notes (Phase 1)

## Core Privacy Principles

1. **Strict Local Boundary:** Personal documents, file paths, and SQLite FTS5 indexes live exclusively on the local machine (`backend/data/`). They must never be forwarded to SearXNG or any external search provider.
2. **Explicit Origin Trust:** FastAPI CORS explicitly restricts allowed origins via `CORS_ORIGINS` (stripping any `*` wildcard) with `allow_credentials=False`.
3. **Direct SQLite FTS5 Usage:** The backend uses Python's standard `sqlite3` library with WAL journaling (`PRAGMA journal_mode = WAL`), foreign keys enforced (`PRAGMA foreign_keys = ON`), and verified FTS5 support so future document indexing and `bm25()` ranking remain fast and dependency-light.

## Phase 1 Data Flow

```text
React + Vite Frontend (127.0.0.1:5173)
  │
  │ GET /api/v1/health
  ▼
FastAPI Backend (127.0.0.1:8000)
  │
  ├─► CORSMiddleware (explicit local web & Tauri origins)
  ├─► HealthService -> SELECT sqlite_version() + temp FTS5 probe
  └─► SQLite DB (backend/data/private_search.db)
```
