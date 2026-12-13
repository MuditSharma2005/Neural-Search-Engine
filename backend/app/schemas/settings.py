"""Pydantic schemas for persisted application settings."""

import re
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator, model_validator

SafeSearchLevel = Literal["off", "moderate", "strict"]
ThemePreference = Literal["light", "dark", "system"]

_AUTOCOMPLETE_BACKEND_RE = re.compile(r"^[a-z0-9_-]{0,32}$")

_CAMEL_TO_SNAKE = {
    "historyEnabled": "history_enabled",
    "searxngUrl": "searxng_url",
    "safeSearch": "safe_search",
    "requestTimeoutMs": "request_timeout_ms",
    "autocompleteEnabled": "autocomplete_enabled",
    "webAutocompleteEnabled": "web_autocomplete_enabled",
    "personalAutocompleteEnabled": "personal_autocomplete_enabled",
    "autocompleteBackend": "autocomplete_backend",
}


class AppSettingsResponse(BaseModel):
    """Serialized application settings returned by GET and PUT /api/settings."""

    history_enabled: bool
    searxng_url: str
    safe_search: SafeSearchLevel
    request_timeout_ms: int
    theme: ThemePreference
    autocomplete_enabled: bool = True
    web_autocomplete_enabled: bool = True
    personal_autocomplete_enabled: bool = True
    autocomplete_backend: str = ""


class AppSettingsUpdateRequest(BaseModel):
    """Validated partial or full update payload for PUT /api/settings."""

    history_enabled: bool | None = None
    searxng_url: str | None = None
    safe_search: SafeSearchLevel | None = None
    request_timeout_ms: int | None = Field(default=None, ge=500, le=60000)
    theme: ThemePreference | None = None
    autocomplete_enabled: bool | None = None
    web_autocomplete_enabled: bool | None = None
    personal_autocomplete_enabled: bool | None = None
    autocomplete_backend: str | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_camel_case_keys(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        normalized = dict(data)
        for camel, snake in _CAMEL_TO_SNAKE.items():
            if snake not in normalized and camel in normalized:
                normalized[snake] = normalized[camel]
        return normalized

    @field_validator("searxng_url")
    @classmethod
    def validate_searxng_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip().rstrip("/")
        parsed = urlparse(trimmed)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("searxng_url must be a valid http:// or https:// URL.")
        return trimmed

    @field_validator("autocomplete_backend")
    @classmethod
    def validate_autocomplete_backend(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not _AUTOCOMPLETE_BACKEND_RE.match(cleaned):
            raise ValueError(
                "autocomplete_backend must contain only lowercase letters, numbers, '-' or '_'."
            )
        return cleaned
