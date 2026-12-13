# Neural Search — QA Test Report (Phase 9)

**Date:** 2026-12-05  
**Scope:** Frontend, Backend, Integration, Security, and Tauri Desktop MVP

---

## 1. Test Commands & Executed Results

| Suite | Command | Result | Scope & Notes |
| --- | --- | --- | --- |
| **Backend (`pytest`)** | `.\.venv\Scripts\python.exe -m pytest` (in `backend/`) | **29 passed, 0 failed** (`3.53s`) | Health & CORS, SQLite migrations & FTS5, SearXNG adapter, PDF/DOCX/TXT/MD indexing, hybrid search & partial failures, query-log redaction, privacy settings, real TCP/HTTP hybrid integration, UNC/traversal/symlink/secret checks |
| **Frontend (`vitest`)** | `npm test` (in `frontend/`) | **11 passed, 0 failed** (`2.64s`) | Home, Search Results (`All`/`Web`/`Personal`), partial failure UI, `Escape` dismissal/clear, loading skeletons, empty & retry states, My Files filters, Settings & Privacy page, disabled history check, responsive nav landmarks, Tauri desktop bridge detection (mocked `fetch` & `__TAURI_INTERNALS__`) |
| **Frontend Build** | `npm run build` (`tsc -b && vite build` in `frontend/`) | **Passed** (`727ms`, 66 modules) | Strict TypeScript check + Vite production bundle (`dist/`) |
| **Desktop Rust (`cargo test`)** | `cargo test` (in `desktop/src-tauri/`) | **2 passed, 0 failed** (`7.97s`) | Real PyInstaller sidecar spawn, ephemeral port, AppData SQLite persistence across restarts, hybrid search, safe shutdown, and `validate_open_candidate` path/extension security |
| **Live Desktop Executable** | Launch `desktop/src-tauri/target/release/private-search.exe`, probe processes & AppData DB, send `CloseMainWindow()` | **Passed** | `APP_RUNNING=True`, `BACKEND_RUNNING=True`, `APPDATA_DB_EXISTS=True`, `CLOSE_SENT=True`, `BACKEND_AFTER_EXIT=True` (zero orphan backend processes) |
| **Desktop NSIS Bundler** | `npx tauri bundle --bundles nsis` (in `desktop/`) | **Failed (`os error 32`)** | Host Windows file lock (`The process cannot access the file because it is being used by another process`) on `makensis` output after earlier Phase 8 bundle succeeded |

---

## 2. Coverage by QA Area

### Frontend
- **Search input & mode switching:** Verified `All` / `Web` / `Personal` radio selector, `Enter` submit, `/` shortcut focus, `Escape` suggestion dismissal and query clearing, and tab switching (`All`, `Web`, `Personal`).
- **Result rendering:** Verified `WebResultCard` (`target="_blank" rel="noopener noreferrer"`, domain/engine labels, unsafe `javascript:` URL blocking) and `PersonalDocumentCard` (file type, path, snippet, `Open file` control).
- **Responsive layouts & themes:** Verified both `Primary navigation` and `Mobile navigation` landmarks render and track active routes; verified `Light` and `Dark` theme switching (`html.dark` class toggle).
- **Loading, empty, and error states:** Verified separate `Searching Personal Files...` and `Searching Public Web...` skeletons, empty results & empty file list states, partial source failure banners, and network error `Retry` flow.

### Backend & Integration
- **API validation & database operations:** Verified Pydantic `400`/`422` validation on blank queries, invalid URLs, and out-of-range timeouts; verified idempotent SQLite migrations and atomic FTS5 updates/deletions.
- **Real TCP/HTTP hybrid search, reindex & removal:** Verified `GET /api/search?q=hybrid&type=all` against a real local `ThreadingHTTPServer` over TCP loopback alongside real SQLite FTS5 indexing, document deletion (`DELETE /api/documents/{id}`), and reindexing (`POST /api/documents/reindex`).
- **Partial failures & privacy settings:** Verified `type=all` succeeds with `200` when either SearXNG or FTS5 fails, `?q=...` query redaction (`[REDACTED]`) across logs by default, personal document isolation from SearXNG, and history toggle / individual & full deletion.

### Security
- **Path traversal & UNC paths:** Blocked `..` traversal (`400`), relative paths (`400`), and Windows/POSIX UNC network paths `\\...` / `//...` (`403`) in both backend and desktop `open_indexed_file`.
- **Symlinks, file types, & file sizes:** Blocked symbolic links (`403`), non-`.pdf`/`.txt`/`.docx`/`.md` uploads, corrupted PDFs, and oversized files (`> MAX_DOCUMENT_SIZE_MB`) per-item without crashing batches.
- **Unsafe URLs & secrets:** Blocked `javascript:`, `data:`, `file:`, and malformed URLs in backend and frontend; scanned `backend/app`, `frontend/src`, and `desktop/src-tauri/src` for hardcoded credential patterns with zero matches.

### Desktop (Tauri)
- **Startup, lifecycle, persistence & safe shutdown:** Verified `private-search.exe` starts the managed `private-search-backend` sidecar, creates `private_search.db` in `%APPDATA%\com.privatesearch.desktop`, persists documents & search history across restarts (`cargo test`), and terminates the entire backend process tree cleanly on window close.

---

## 3. Bugs Found & Fixed During Phase 9

1. **High — Reindexing Vault-Stored Browser Uploads Overwrote Display Name:**
   - *Symptom:* Running `POST /api/documents/reindex` on an uploaded file replaced `file_name` (e.g. `guide.md`) with the internal UUID vault filename (`<uuid>_guide.md`).
   - *Fix:* Passed `display_name=record.file_name` in `DocumentIndexingService.reindex` ([indexing_service.py](file:///d:/Search%20Engine/backend/app/services/indexing_service.py)) and rebuilt the PyInstaller sidecar.
2. **High — UNC Network Paths Accepted by Local Path Validator:**
   - *Symptom:* Python `Path(r"\\server\share\file").is_absolute()` returns `True` on Windows, which could allow SMB path lookups when `authorized_index_dirs` is empty in desktop mode.
   - *Fix:* Explicitly rejected `\\` and `//` prefixes with `403 Forbidden` in [paths.py](file:///d:/Search%20Engine/backend/app/utils/paths.py) and in desktop [lib.rs](file:///d:/Search%20Engine/desktop/src-tauri/src/lib.rs).
3. **Medium — Rust `[lib]` `staticlib`/`cdylib` Archive Lock Contention:**
   - *Symptom:* Building unnecessary mobile `staticlib`/`cdylib` targets triggered Windows `os error 32` archive rename errors on desktop builds.
   - *Fix:* Restricted `[lib]` in [Cargo.toml](file:///d:/Search%20Engine/desktop/src-tauri/Cargo.toml) to `crate-type = ["rlib"]`.

---

## 4. Known Issues & Limitations

- **NSIS Installer Bundling (`os error 32`):** While `private-search.exe` (`10,134,016` bytes) compiled and passed live execution tests, `makensis` failed during Phase 9 re-bundling due to a host Windows file lock (`os error 32`, typically real-time antivirus scanning on freshly written binaries).
- **No External SearXNG Instance Running on Host:** Docker/WSL2 are not installed on this machine; live external SearXNG search requires pointing `SEARXNG_URL` in `backend/.env` or Settings to a running SearXNG instance (`json` format enabled).
- **Headless Native Dialog Coverage:** Tauri's native OS file/folder dialog popup and OS default-app launch (`open_indexed_file`) were verified via Rust unit validation and frontend runtime bridge tests rather than interactive GUI automation clicks.
