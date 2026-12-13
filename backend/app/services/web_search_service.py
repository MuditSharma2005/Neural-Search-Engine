"""Service layer normalizing SearXNG responses into validated web search results."""

import hashlib
import html
import logging
import re
import time

from app.adapters.searxng_adapter import SearxngAdapter
from app.schemas.search import WebSearchResponse, WebSearchResultSchema
from app.utils.urls import extract_domain, validate_http_url

logger = logging.getLogger(__name__)

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")

PRIVACY_NOTICE = (
    "SearXNG acts as a metasearch layer and forwards web queries to its configured "
    "upstream search engines. Personal documents are never sent to SearXNG."
)


def _clean_text(raw: object) -> str:
    if not isinstance(raw, str):
        return ""
    unescaped = html.unescape(raw)
    stripped = _HTML_TAG_RE.sub("", unescaped)
    return _WHITESPACE_RE.sub(" ", stripped).strip()


class WebSearchService:
    """Orchestrates public web search via SearxngAdapter without touching local files."""

    def __init__(self, adapter: SearxngAdapter) -> None:
        self._adapter = adapter

    async def search_web(
        self,
        query: str,
        page: int = 1,
        limit: int = 20,
        safe_search: str = "moderate",
    ) -> WebSearchResponse:
        """Query SearXNG, validate result URLs, and normalize result items."""
        started = time.perf_counter()
        raw_response = await self._adapter.search(
            query=query,
            page=page,
            safe_search=safe_search,
        )

        normalized_results: list[WebSearchResultSchema] = []
        seen_urls: set[str] = set()

        for item in raw_response.results:
            validated_url = validate_http_url(item.get("url"))
            if not validated_url or validated_url in seen_urls:
                continue

            seen_urls.add(validated_url)
            domain = extract_domain(validated_url)
            title = _clean_text(item.get("title")) or domain
            description = _clean_text(
                item.get("content") or item.get("description") or item.get("snippet")
            )

            engine_val = item.get("engine")
            if not isinstance(engine_val, str) or not engine_val.strip():
                engines_list = item.get("engines")
                engine_val = (
                    str(engines_list[0])
                    if isinstance(engines_list, list) and engines_list
                    else None
                )
            else:
                engine_val = engine_val.strip()

            result_id = hashlib.sha256(validated_url.encode("utf-8")).hexdigest()[:16]
            normalized_results.append(
                WebSearchResultSchema(
                    id=result_id,
                    title=title,
                    url=validated_url,
                    description=description,
                    domain=domain,
                    engine=engine_val,
                )
            )

            if len(normalized_results) >= limit:
                break

        duration_ms = max(1, round((time.perf_counter() - started) * 1000))
        logger.info(
            "Web search completed in %dms with %d valid results",
            duration_ms,
            len(normalized_results),
        )

        return WebSearchResponse(
            query=query,
            page=page,
            results=normalized_results,
            total_results=len(normalized_results),
            duration_ms=duration_ms,
            privacy_notice=PRIVACY_NOTICE,
        )
