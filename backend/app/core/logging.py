"""Centralized logging configuration with default search-query redaction."""

import logging
import re

_QUERY_PARAM_RE = re.compile(
    r"([?&](?:q|query|lat|lon|latitude|longitude)=)([^&\s\"']+)",
    re.IGNORECASE,
)


def _needs_redaction(text: str) -> bool:
    lowered = text.lower()
    return (
        "q=" in lowered
        or "query=" in lowered
        or "lat=" in lowered
        or "lon=" in lowered
        or "latitude=" in lowered
        or "longitude=" in lowered
    )


class RedactingQueryFilter(logging.Filter):
    """Redact sensitive search query & coordinate parameters from log records by default."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str) and _needs_redaction(record.msg):
            record.msg = _QUERY_PARAM_RE.sub(r"\1[REDACTED]", record.msg)

        if isinstance(record.args, tuple):
            record.args = tuple(
                _QUERY_PARAM_RE.sub(r"\1[REDACTED]", str(arg))
                if _needs_redaction(str(arg))
                else arg
                for arg in record.args
            )
        elif isinstance(record.args, dict):
            record.args = {
                k: (
                    _QUERY_PARAM_RE.sub(r"\1[REDACTED]", str(v))
                    if _needs_redaction(str(v))
                    else v
                )
                for k, v in record.args.items()
            }
        return True


def configure_logging(level: str = "INFO", log_search_queries: bool = False) -> None:
    """Configure root, httpx, and uvicorn access loggers with optional query redaction."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    root_logger = logging.getLogger()

    if not root_logger.handlers:
        logging.basicConfig(
            level=numeric_level,
            format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        )
    else:
        root_logger.setLevel(numeric_level)

    targets: list[logging.Filterer] = [
        *root_logger.handlers,
        root_logger,
        logging.getLogger("uvicorn.access"),
        logging.getLogger("httpx"),
        logging.getLogger("httpx._client"),
    ]
    for target in targets:
        existing_filters = [f for f in target.filters if isinstance(f, RedactingQueryFilter)]
        if log_search_queries:
            for f in existing_filters:
                target.removeFilter(f)
        elif not existing_filters:
            target.addFilter(RedactingQueryFilter())
