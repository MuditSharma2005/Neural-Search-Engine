"""URL validation and domain extraction helpers for external search results."""

from urllib.parse import urlsplit


def validate_http_url(raw_url: str | None) -> str | None:
    """Validate that raw_url is a well-formed http/https URL without control chars."""
    if not raw_url or not isinstance(raw_url, str):
        return None
    cleaned = raw_url.strip()
    if not cleaned or any(ch.isspace() or ord(ch) < 32 for ch in cleaned):
        return None

    try:
        parsed = urlsplit(cleaned)
    except ValueError:
        return None

    if parsed.scheme.lower() not in {"http", "https"}:
        return None
    if not parsed.netloc or not parsed.hostname:
        return None

    return cleaned


def extract_domain(validated_url: str) -> str:
    """Extract lowercase hostname from a validated HTTP(S) URL."""
    hostname = urlsplit(validated_url).hostname or ""
    return hostname.lower()
