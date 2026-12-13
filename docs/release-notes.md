# Neural Search — Release Notes (`v0.1.0-mvp`)

**Release Date:** 2026-12-05  
**Target:** Minimum Viable Product (Web + Windows Desktop via Tauri v2)

---

## What's Included in v0.1.0

### Core Search Capabilities
- **Public Web Search:** Configurable `SearxngAdapter` (`GET /api/search/web`) with URL scheme validation (`http`/`https`), HTML cleanup, timeout (`504`) and connection (`502`) error handling, and metasearch privacy disclosures.
- **Local Personal Document Search:** On-device text extraction for **PDF** (`PyMuPDF`), **DOCX** (`python-docx`), **TXT**, and **Markdown** (`POST /api/documents/index`, `POST /api/documents/reindex`, `GET /api/documents`, `DELETE /api/documents/{id}`), backed by SQLite FTS5 `bm25()` ranking, snippets, SHA-256 duplicate/change detection, and pagination (`GET /api/search/personal`).
- **Unified Hybrid Search:** Concurrent orchestration (`GET /api/search?q=...&type=all|web|personal`) with categorized `web_results` and `personal_results` plus independent partial-failure handling.

### Privacy & User Experience
- **Responsive Light/Dark Web UI:** Minimalist **Home**, **Search Results**, **My Files**, **Settings**, and **Privacy & Data Flow** pages with keyboard shortcuts (`/`, `Enter`, `Escape`, arrow-key tabs).
- **Privacy Controls:** Local-only search history with enable/disable toggle, individual and bulk history deletion, personal index wipe (`DELETE /api/documents/index`), configurable SearXNG URL/safe-search/timeout, zero telemetry/trackers, and default `?q=[REDACTED]` query redaction in backend logs.
- **Tauri Desktop Application:** Managed PyInstaller FastAPI sidecar on an ephemeral loopback port, AppData SQLite persistence, Win32 Job Object tree termination on exit, native file/folder dialogs, and validated OS file opening (`open_indexed_file`).

---

## Release Checklist

- [x] Core PRD requirements implemented (web search, personal document search, combined hybrid search, responsive web UI, Tauri desktop app, local privacy controls)
- [x] Environment configuration templated in `backend/.env.example` and `frontend/.env.example` (`.env` files gitignored; zero hardcoded credentials)
- [x] Security boundaries enforced (UNC path rejection, `..` traversal rejection, symlink rejection, file-size limits, unsafe URL filtering, minimal Tauri capabilities)
- [x] Automated backend test suite passing (`pytest`: 29/29 passed)
- [x] Automated frontend test suite and production build passing (`vitest`: 11/11 passed; `tsc -b && vite build`: 66 modules)
- [x] Automated desktop Rust suite passing (`cargo test`: 2/2 passed)
- [x] Live desktop executable verified (`private-search.exe` startup, AppData DB creation, graceful shutdown with zero orphan backend processes)
- [x] Documentation finalized (`README.md`, `docs/architecture.md`, `docs/searxng-setup.md`, `docs/test-report.md`, `desktop/README.md`, `docs/release-notes.md`)
- [ ] Optional: Re-run `npx tauri bundle --bundles nsis` outside real-time AV file locks if a fresh `.exe` installer package is needed for distribution
