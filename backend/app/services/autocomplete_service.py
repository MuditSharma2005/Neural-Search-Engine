"""Modular search autocomplete service uniting history, local FTS5 docs, and SearXNG."""

import asyncio
from dataclasses import dataclass
import hashlib
import logging
from pathlib import Path
import re
import time
from typing import Literal

from app.adapters.searxng_adapter import SearxngAdapter
from app.repositories.document_repository import DocumentRepository
from app.repositories.history_repository import HistoryRepository
from app.schemas.search import (
    AutocompleteResponse,
    AutocompleteSuggestionSchema,
    SearchType,
)

logger = logging.getLogger(__name__)

_PHRASE_WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9'_-]*")


@dataclass(frozen=True)
class AutocompleteConfig:
    """Privacy and source toggles governing autocomplete execution."""

    autocomplete_enabled: bool = True
    history_enabled: bool = True
    web_autocomplete_enabled: bool = True
    personal_autocomplete_enabled: bool = True
    autocomplete_backend: str = ""


def _extract_matching_phrase(snippet: str, query: str) -> str | None:
    """Extract a concise 1-4 word completion phrase matching the query prefix."""
    cleaned_query = " ".join(query.split()).strip()
    if not cleaned_query or not snippet:
        return None

    lowered_query = cleaned_query.lower()
    words = _PHRASE_WORD_RE.findall(snippet)
    if not words:
        return None

    query_tokens = _PHRASE_WORD_RE.findall(lowered_query)
    if not query_tokens:
        return None
    last_token = query_tokens[-1]

    for idx in range(len(words)):
        window_2 = " ".join(words[idx : idx + len(query_tokens)]).lower()
        if window_2.startswith(lowered_query) or words[idx].lower().startswith(last_token):
            phrase = " ".join(words[idx : idx + min(4, len(query_tokens) + 2)]).strip()
            if len(phrase) >= len(cleaned_query) and phrase.lower() != lowered_query:
                return phrase

    return None


def _score_suggestion(text: str, query: str, base_score: float) -> float:
    """Rank suggestions prioritizing exact prefix matches and word-boundary matches."""
    lowered_text = text.lower()
    lowered_query = query.lower()
    score = base_score
    if lowered_text.startswith(lowered_query):
        score += 40.0
    elif f" {lowered_query}" in lowered_text:
        score += 22.0
    elif lowered_query in lowered_text:
        score += 10.0

    # Slightly prefer concise, readable completions over overly long filenames.
    score -= min(len(text), 120) * 0.05
    return round(score, 4)


def _suggestion_id(category: str, text: str) -> str:
    return hashlib.sha256(f"{category}:{text.casefold()}".encode("utf-8")).hexdigest()[:16]


class AutocompleteService:
    """Generates privacy-first autocomplete suggestions from modular local & external sources."""

    def __init__(
        self,
        history_repository: HistoryRepository,
        document_repository: DocumentRepository,
        searxng_adapter: SearxngAdapter,
        config: AutocompleteConfig,
    ) -> None:
        self._history_repo = history_repository
        self._doc_repo = document_repository
        self._searxng_adapter = searxng_adapter
        self._config = config

    async def suggest(
        self,
        query: str,
        search_type: SearchType = "all",
        limit: int = 8,
    ) -> AutocompleteResponse:
        """Collect, deduplicate, and rank suggestions across enabled modular sources."""
        started = time.perf_counter()
        cleaned = " ".join(query.split()).strip()

        if not self._config.autocomplete_enabled or len(cleaned) < 2:
            return AutocompleteResponse(
                query=cleaned,
                search_type=search_type,
                suggestions=[],
                total_suggestions=0,
                web_source_status="disabled",
                duration_ms=max(1, round((time.perf_counter() - started) * 1000)),
            )

        include_history = self._config.history_enabled
        include_personal = (
            self._config.personal_autocomplete_enabled and search_type in {"all", "personal"}
        )
        include_web = (
            self._config.web_autocomplete_enabled and search_type in {"all", "web"}
        )

        history_task = (
            asyncio.to_thread(self._history_repo.search_matching, cleaned, min(limit, 5))
            if include_history
            else None
        )
        personal_task = (
            asyncio.to_thread(self._doc_repo.suggest_local, cleaned, min(limit, 5))
            if include_personal
            else None
        )
        web_task = (
            self._searxng_adapter.autocomplete(
                cleaned,
                backend=self._config.autocomplete_backend or None,
                limit=limit,
            )
            if include_web
            else None
        )

        async def _empty_list() -> list:
            return []

        history_outcome, personal_outcome, web_outcome = await asyncio.gather(
            history_task if history_task is not None else _empty_list(),
            personal_task if personal_task is not None else _empty_list(),
            web_task if web_task is not None else _empty_list(),
            return_exceptions=True,
        )

        candidates: list[AutocompleteSuggestionSchema] = []

        if not isinstance(history_outcome, BaseException):
            for idx, record in enumerate(history_outcome):
                candidates.append(
                    AutocompleteSuggestionSchema(
                        id=_suggestion_id("history", f"{record.id}:{record.query}"),
                        text=record.query,
                        category="history",
                        sub_label=f"Recent · {record.search_type}",
                        history_id=record.id,
                        score=_score_suggestion(record.query, cleaned, 90.0 - idx * 2.0),
                    )
                )
        else:
            logger.debug("History autocomplete lookup failed: %s", history_outcome)

        if not isinstance(personal_outcome, BaseException):
            for idx, (doc, snippet, match_kind) in enumerate(personal_outcome):
                if match_kind == "filename":
                    display_text = Path(doc.file_name).stem or doc.file_name
                    if display_text.casefold() == cleaned.casefold():
                        display_text = doc.file_name
                else:
                    display_text = _extract_matching_phrase(snippet, cleaned) or (
                        Path(doc.file_name).stem or doc.file_name
                    )

                candidates.append(
                    AutocompleteSuggestionSchema(
                        id=_suggestion_id("personal", f"{doc.id}:{display_text}"),
                        text=display_text,
                        category="personal",
                        sub_label=f"Local {doc.file_type.upper()} · {doc.file_name}",
                        document_id=doc.id,
                        file_name=doc.file_name,
                        file_path=doc.file_path,
                        file_type=doc.file_type,
                        score=_score_suggestion(display_text, cleaned, 72.0 - idx * 2.0),
                    )
                )
        else:
            logger.debug("Personal document autocomplete lookup failed: %s", personal_outcome)

        web_status: Literal["ok", "unavailable", "disabled"] = (
            "disabled" if not include_web else "ok"
        )
        if include_web:
            if isinstance(web_outcome, BaseException):
                web_status = "unavailable"
                logger.debug("Web autocomplete unavailable: %s", web_outcome)
            else:
                for idx, suggestion_text in enumerate(web_outcome):
                    candidates.append(
                        AutocompleteSuggestionSchema(
                            id=_suggestion_id("web", suggestion_text),
                            text=suggestion_text,
                            category="web",
                            sub_label="Web suggestion",
                            score=_score_suggestion(suggestion_text, cleaned, 60.0 - idx * 2.0),
                        )
                    )

        # Deduplicate case-insensitively while keeping the highest-ranked entry per phrase.
        candidates.sort(key=lambda item: item.score, reverse=True)
        deduped: list[AutocompleteSuggestionSchema] = []
        seen_texts: set[str] = set()
        for item in candidates:
            key = item.text.casefold()
            if key in seen_texts:
                continue
            seen_texts.add(key)
            deduped.append(item)
            if len(deduped) >= limit:
                break

        duration_ms = max(1, round((time.perf_counter() - started) * 1000))
        return AutocompleteResponse(
            query=cleaned,
            search_type=search_type,
            suggestions=deduped,
            total_suggestions=len(deduped),
            web_source_status=web_status,
            duration_ms=duration_ms,
        )
