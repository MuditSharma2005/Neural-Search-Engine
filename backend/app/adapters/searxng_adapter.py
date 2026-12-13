"""HTTP adapter for querying a configured SearXNG metasearch instance."""

from dataclasses import dataclass
import logging
from typing import Any

import httpx

from app.core.exceptions import ExternalSearchError

logger = logging.getLogger(__name__)

_SAFE_SEARCH_MAP = {
    "off": "0",
    "moderate": "1",
    "strict": "2",
}


@dataclass(frozen=True)
class RawSearxngResponse:
    """Validated JSON payload returned by SearXNG /search?format=json."""

    query: str
    results: list[dict[str, Any]]
    number_of_results: int | None = None
    unresponsive_engines: list[str] | None = None


class SearxngAdapter:
    """Async adapter communicating strictly with the configured SearXNG endpoint."""

    def __init__(
        self,
        base_url: str,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base_url = base_url.strip().rstrip("/")
        self._timeout_seconds = max(0.5, timeout_seconds)
        self._transport = transport

    @property
    def base_url(self) -> str:
        return self._base_url

    async def search(
        self,
        query: str,
        page: int = 1,
        safe_search: str = "moderate",
    ) -> RawSearxngResponse:
        """Query SearXNG JSON search API and handle network/timeout/HTTP errors."""
        if not self._base_url:
            raise ExternalSearchError(
                "SearXNG URL is not configured.",
                status_code=503,
                code="searxng_not_configured",
            )

        endpoint = f"{self._base_url}/search"
        params = {
            "q": query,
            "format": "json",
            "pageno": str(page),
            "safesearch": _SAFE_SEARCH_MAP.get(safe_search, "1"),
        }

        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(self._timeout_seconds),
                transport=self._transport,
                follow_redirects=False,
            ) as client:
                response = await client.get(
                    endpoint,
                    params=params,
                    headers={"Accept": "application/json"},
                )
        except httpx.TimeoutException as exc:
            logger.warning("SearXNG request timed out after %.1fs: %s", self._timeout_seconds, exc)
            raise ExternalSearchError(
                f"Web search timed out after {self._timeout_seconds:.1f}s waiting for SearXNG.",
                status_code=504,
                code="web_search_timeout",
            ) from exc
        except httpx.RequestError as exc:
            logger.warning("Failed to connect to SearXNG at %s: %s", self._base_url, exc)
            raise ExternalSearchError(
                f"Unable to connect to SearXNG at {self._base_url}. Verify the instance is running.",
                status_code=502,
                code="web_search_connection_error",
            ) from exc

        if response.status_code == 403:
            raise ExternalSearchError(
                "SearXNG rejected the JSON API request (HTTP 403). Ensure 'json' is enabled under search.formats in SearXNG settings.yml.",
                status_code=502,
                code="searxng_json_disabled",
            )

        if response.status_code >= 400:
            raise ExternalSearchError(
                f"SearXNG returned HTTP {response.status_code}.",
                status_code=502,
                code="searxng_http_error",
            )

        try:
            payload = response.json()
        except ValueError as exc:
            logger.warning("SearXNG returned non-JSON response: %s", exc)
            raise ExternalSearchError(
                "SearXNG returned an invalid non-JSON response.",
                status_code=502,
                code="searxng_invalid_response",
            ) from exc

        if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
            raise ExternalSearchError(
                "SearXNG response is missing a valid 'results' list.",
                status_code=502,
                code="searxng_invalid_response",
            )

        unresponsive_raw = payload.get("unresponsive_engines")
        unresponsive: list[str] = []
        if isinstance(unresponsive_raw, list):
            for entry in unresponsive_raw:
                if isinstance(entry, str):
                    unresponsive.append(entry)
                elif isinstance(entry, list) and entry:
                    unresponsive.append(str(entry[0]))

        return RawSearxngResponse(
            query=str(payload.get("query", query)),
            results=[item for item in payload["results"] if isinstance(item, dict)],
            number_of_results=(
                int(payload["number_of_results"])
                if isinstance(payload.get("number_of_results"), (int, float))
                else None
            ),
            unresponsive_engines=unresponsive or None,
        )

    async def autocomplete(
        self,
        query: str,
        backend: str | None = None,
        limit: int = 8,
    ) -> list[str]:
        """Fetch query completions from SearXNG /autocompleter (OpenSearch JSON format)."""
        if not self._base_url:
            return []

        endpoint = f"{self._base_url}/autocompleter"
        params: dict[str, str] = {"q": query}
        if backend and backend.strip():
            params["autocomplete"] = backend.strip().lower()

        autocomplete_timeout = min(self._timeout_seconds, 2.5)
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(autocomplete_timeout),
                transport=self._transport,
                follow_redirects=False,
            ) as client:
                response = await client.get(
                    endpoint,
                    params=params,
                    headers={"Accept": "application/x-suggestions+json, application/json"},
                )
        except httpx.TimeoutException as exc:
            logger.debug("SearXNG autocomplete timed out after %.1fs", autocomplete_timeout)
            raise ExternalSearchError(
                "Web autocomplete timed out.",
                status_code=504,
                code="web_autocomplete_timeout",
            ) from exc
        except httpx.RequestError as exc:
            logger.debug("SearXNG autocomplete unreachable at %s: %s", self._base_url, exc)
            raise ExternalSearchError(
                f"Unable to reach SearXNG autocomplete at {self._base_url}.",
                status_code=502,
                code="web_autocomplete_connection_error",
            ) from exc

        if response.status_code >= 400:
            raise ExternalSearchError(
                f"SearXNG autocomplete returned HTTP {response.status_code}.",
                status_code=502,
                code="web_autocomplete_http_error",
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise ExternalSearchError(
                "SearXNG autocomplete returned invalid JSON.",
                status_code=502,
                code="web_autocomplete_invalid_response",
            ) from exc

        raw_suggestions: list[Any] = []
        if isinstance(payload, list) and len(payload) >= 2 and isinstance(payload[1], list):
            raw_suggestions = payload[1]
        elif isinstance(payload, dict) and isinstance(payload.get("suggestions"), list):
            raw_suggestions = payload["suggestions"]

        deduped: list[str] = []
        seen: set[str] = set()
        for item in raw_suggestions:
            if not isinstance(item, str):
                continue
            cleaned = " ".join(item.split()).strip()
            if not cleaned:
                continue
            lowered = cleaned.casefold()
            if lowered in seen:
                continue
            seen.add(lowered)
            deduped.append(cleaned)
            if len(deduped) >= limit:
                break

        return deduped
