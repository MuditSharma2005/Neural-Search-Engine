"""Pydantic schemas for local search history endpoints."""

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.history import SearchHistoryRecord

SearchType = Literal["all", "web", "personal"]


class SearchHistoryItemSchema(BaseModel):
    """Serialized representation of a saved search history entry."""

    id: str
    query: str
    search_type: SearchType
    searched_at: str

    @classmethod
    def from_record(cls, record: SearchHistoryRecord) -> "SearchHistoryItemSchema":
        return cls(
            id=record.id,
            query=record.query,
            search_type=record.search_type,  # type: ignore[arg-type]
            searched_at=record.searched_at,
        )


class SearchHistoryCreateRequest(BaseModel):
    """Validated payload for recording a local search history entry."""

    query: str = Field(min_length=1, max_length=500)
    search_type: SearchType = "all"

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict) and "search_type" not in data and "mode" in data:
            return {**data, "search_type": data["mode"]}
        return data

    @field_validator("query")
    @classmethod
    def strip_and_validate_query(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Search query cannot be blank.")
        return trimmed


class SearchHistoryListResponse(BaseModel):
    """Response payload for GET /api/history."""

    items: list[SearchHistoryItemSchema]
    total: int


class ClearHistoryResponse(BaseModel):
    """Response payload for DELETE /api/history."""

    cleared: int
