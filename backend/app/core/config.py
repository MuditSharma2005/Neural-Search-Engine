"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
import sys

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = (
    Path(sys.executable).resolve().parent
    if getattr(sys, "frozen", False)
    else Path(__file__).resolve().parents[2]
)


class Settings(BaseSettings):
    """Runtime configuration for the Neural Search backend."""

    app_name: str = "Neural Search API"
    app_version: str = "0.1.0"
    environment: str = "development"
    log_level: str = "INFO"
    log_search_queries: bool = False
    api_prefix: str = "/api/v1"

    host: str = "127.0.0.1"
    port: int = 8000

    database_path: str = "data/private_search.db"
    cors_origins: str = (
        "http://localhost:5174,"
        "http://127.0.0.1:5174,"
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://localhost:1420,"
        "http://127.0.0.1:1420,"
        "tauri://localhost,"
        "http://tauri.localhost"
    )
    searxng_url: str = "http://127.0.0.1:8080"

    # Personal document indexing security & storage
    allow_local_folder_indexing: bool = False
    authorized_index_dirs: str = ""
    max_document_size_mb: int = 25
    document_vault_dir: str = "data/vault"

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins, ignoring blank entries and wildcards."""
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def resolved_database_path(self) -> str:
        """Return ':memory:' or an absolute filesystem path for the SQLite database."""
        if self.database_path == ":memory:":
            return ":memory:"
        path = Path(self.database_path)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return str(path.resolve())

    @property
    def max_document_size_bytes(self) -> int:
        """Maximum allowed file size per document in bytes."""
        return max(1, self.max_document_size_mb) * 1024 * 1024

    @property
    def resolved_vault_dir(self) -> Path:
        """Return resolved directory for explicitly uploaded personal document copies."""
        path = Path(self.document_vault_dir)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return path.resolve()

    @property
    def authorized_index_dir_paths(self) -> list[Path]:
        """Parse explicitly authorized root directories for desktop/local folder indexing."""
        roots: list[Path] = []
        for raw in self.authorized_index_dirs.split(","):
            cleaned = raw.strip()
            if not cleaned:
                continue
            roots.append(Path(cleaned).expanduser().resolve())
        return roots


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
