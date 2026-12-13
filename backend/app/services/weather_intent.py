"""Natural-language weather query detection and location/timeframe extraction."""

from dataclasses import dataclass
import re

from app.schemas.weather import WeatherFocusMetric, WeatherTimeframe

_EXPLICIT_NON_WEATHER_TERMS_RE = re.compile(
    r"\b(?:api|sdk|library|python|javascript|typescript|react|rust|tauri|fastapi|"
    r"tutorial|code|github|docs|documentation|algorithm|pdf|docx|definition|"
    r"meaning|essay|history|wiki|wikipedia|dataset|model|news|forecasting\s+method)\b",
    re.IGNORECASE,
)

_STRONG_WEATHER_TRIGGER_RE = re.compile(
    r"\b(?:weather|forecast|temperature|temp|humidity|rain(?:ing|y|fall)?|"
    r"drizzle|thunderstorm|snow(?:ing|fall)?|wind\s+speed|precipitation)\b",
    re.IGNORECASE,
)

_RAIN_QUESTION_RE = re.compile(
    r"^(?:will\s+it|is\s+it\s+(?:going\s+to)?)\s+(?:rain|snow|be\s+(?:sunny|cloudy|hot|cold|warm|rainy|windy))\b",
    re.IGNORECASE,
)

_PREPOSITION_LOCATION_RE = re.compile(
    r"\b(?:in|for|at|of)\s+([A-Za-z][A-Za-z\s,.'-]{1,60})$",
    re.IGNORECASE,
)

_LEADING_LOCATION_RE = re.compile(
    r"^([A-Za-z][A-Za-z\s,.'-]{1,50}?)\s+(?:weather|forecast|temperature|temp|humidity|rain)\b",
    re.IGNORECASE,
)

_TRAILING_TIME_WORDS_RE = re.compile(
    r"\b(?:today|tomorrow|tonight|right\s+now|now|currently|this\s+week|next\s+week|"
    r"for\s+today|for\s+tomorrow|for\s+7\s+days?|7-day|7\s+day|weekly)\b[\s?!.,]*$",
    re.IGNORECASE,
)

_LEADING_TIME_MODIFIER_RE = re.compile(
    r"^(?:today'?s?|tomorrow'?s?|current|live|local|7-day|7\s+day|10-day|weekly)\s+",
    re.IGNORECASE,
)

_INVALID_LOCATION_WORDS = {
    "today",
    "tomorrow",
    "tonight",
    "now",
    "currently",
    "week",
    "forecast",
    "weather",
    "temperature",
    "humidity",
    "rain",
    "my",
    "here",
    "outside",
    "area",
    "location",
}


@dataclass(frozen=True)
class WeatherIntent:
    """Structured interpretation of a user search query for weather routing."""

    is_weather: bool
    location: str | None = None
    timeframe: WeatherTimeframe = "current"
    focus_metric: WeatherFocusMetric = "general"


def _detect_timeframe(lowered: str) -> WeatherTimeframe:
    if re.search(r"\b(?:7[\s-]?day|week(?:ly)?|next\s+7\s+days)\b", lowered):
        return "7-day"
    if "tomorrow" in lowered:
        return "tomorrow"
    if "today" in lowered or "tonight" in lowered:
        return "today"
    return "current"


def _detect_focus_metric(lowered: str) -> WeatherFocusMetric:
    if re.search(r"\b(?:temperature|temp|hot|cold|warm)\b", lowered):
        return "temperature"
    if "humidity" in lowered:
        return "humidity"
    if re.search(r"\b(?:rain|raining|rainy|rainfall|precipitation|drizzle|snow)\b", lowered):
        return "rain"
    if "wind" in lowered:
        return "wind"
    return "general"


def _clean_location_candidate(raw: str) -> str | None:
    candidate = raw.strip(" ?!.,;:\"'")
    # Iteratively strip trailing timeframe words like "Jaipur today" -> "Jaipur"
    for _ in range(3):
        updated = _TRAILING_TIME_WORDS_RE.sub("", candidate).strip(" ?!.,;:\"'")
        if updated == candidate:
            break
        candidate = updated

    candidate = re.sub(r"^(?:the\s+city\s+of\s+|city\s+of\s+)", "", candidate, flags=re.I).strip()
    if len(candidate) < 2:
        return None
    if candidate.lower() in _INVALID_LOCATION_WORDS:
        return None
    # Guard against overly long non-city clauses
    if len(candidate.split()) > 5:
        return None
    return candidate


def detect_weather_intent(raw_query: str) -> WeatherIntent:
    """Detect whether a query requests weather information and extract location/timeframe."""
    cleaned = " ".join(raw_query.split()).strip()
    if len(cleaned) < 3:
        return WeatherIntent(is_weather=False)

    if _EXPLICIT_NON_WEATHER_TERMS_RE.search(cleaned):
        return WeatherIntent(is_weather=False)

    lowered = cleaned.lower()
    has_weather_trigger = bool(_STRONG_WEATHER_TRIGGER_RE.search(cleaned) or _RAIN_QUESTION_RE.search(cleaned))
    if not has_weather_trigger:
        return WeatherIntent(is_weather=False)

    # Reject broad encyclopedic questions unless tied to a location or forecast check
    if re.match(r"^(?:what\s+causes|why\s+does|how\s+does|explain|define)\b", lowered):
        return WeatherIntent(is_weather=False)

    timeframe = _detect_timeframe(lowered)
    focus_metric = _detect_focus_metric(lowered)

    # Strip trailing punctuation/timeframes before matching "in <location>"
    stripped = cleaned.rstrip(" ?!.")
    for _ in range(3):
        next_stripped = _TRAILING_TIME_WORDS_RE.sub("", stripped).strip(" ?!.")
        if next_stripped == stripped:
            break
        stripped = next_stripped

    location: str | None = None
    prep_match = _PREPOSITION_LOCATION_RE.search(stripped)
    if prep_match:
        location = _clean_location_candidate(prep_match.group(1))

    if not location:
        no_prefix = _LEADING_TIME_MODIFIER_RE.sub("", stripped).strip()
        lead_match = _LEADING_LOCATION_RE.match(no_prefix)
        if lead_match:
            location = _clean_location_candidate(lead_match.group(1))

    return WeatherIntent(
        is_weather=True,
        location=location,
        timeframe=timeframe,
        focus_metric=focus_metric,
    )
