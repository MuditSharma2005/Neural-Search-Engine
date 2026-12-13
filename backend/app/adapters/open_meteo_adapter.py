"""Async HTTP adapter for Open-Meteo Geocoding and Weather Forecast APIs."""

import logging
from typing import Any

import httpx

from app.core.exceptions import AppError, ExternalSearchError

logger = logging.getLogger(__name__)

GEOCODING_API_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_API_URL = "https://api.open-meteo.com/v1/forecast"

_WMO_CODES: dict[int, tuple[str, str]] = {
    0: ("Clear sky", "clear"),
    1: ("Mainly clear", "partly-cloudy"),
    2: ("Partly cloudy", "partly-cloudy"),
    3: ("Overcast", "cloudy"),
    45: ("Foggy", "fog"),
    48: ("Depositing rime fog", "fog"),
    51: ("Light drizzle", "drizzle"),
    53: ("Moderate drizzle", "drizzle"),
    55: ("Dense drizzle", "drizzle"),
    56: ("Light freezing drizzle", "drizzle"),
    57: ("Dense freezing drizzle", "drizzle"),
    61: ("Slight rain", "rain"),
    63: ("Moderate rain", "rain"),
    65: ("Heavy rain", "rain"),
    66: ("Light freezing rain", "rain"),
    67: ("Heavy freezing rain", "rain"),
    71: ("Slight snowfall", "snow"),
    73: ("Moderate snowfall", "snow"),
    75: ("Heavy snowfall", "snow"),
    77: ("Snow grains", "snow"),
    80: ("Slight rain showers", "rain"),
    81: ("Moderate rain showers", "rain"),
    82: ("Violent rain showers", "rain"),
    85: ("Slight snow showers", "snow"),
    86: ("Heavy snow showers", "snow"),
    95: ("Thunderstorm", "thunderstorm"),
    96: ("Thunderstorm with slight hail", "thunderstorm"),
    99: ("Thunderstorm with heavy hail", "thunderstorm"),
}

_COMPASS_DIRECTIONS = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")


def describe_wmo_code(code: int) -> tuple[str, str]:
    """Map an Open-Meteo WMO weather interpretation code to (label, icon_key)."""
    return _WMO_CODES.get(code, ("Cloudy", "cloudy"))


def degrees_to_compass(degrees: float | int | None) -> str:
    """Convert meteorological wind bearing degrees into an 8-point compass direction."""
    if degrees is None:
        return "N"
    idx = round((float(degrees) % 360.0) / 45.0) % 8
    return _COMPASS_DIRECTIONS[idx]


def format_location_display_name(
    name: str,
    admin1: str | None = None,
    country: str | None = None,
) -> str:
    parts = [name.strip()]
    if admin1 and admin1.strip() and admin1.strip().lower() != name.strip().lower():
        parts.append(admin1.strip())
    if country and country.strip():
        parts.append(country.strip())
    return ", ".join(parts)


class OpenMeteoAdapter:
    """Communicates exclusively with official Open-Meteo Geocoding and Forecast endpoints."""

    def __init__(
        self,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._timeout_seconds = max(1.0, min(timeout_seconds, 15.0))
        self._transport = transport

    async def geocode(self, location_name: str, count: int = 5) -> list[dict[str, Any]]:
        """Resolve city or region name into coordinates via Open-Meteo Geocoding API."""
        cleaned = " ".join(location_name.split()).strip()
        if len(cleaned) < 2:
            raise AppError(
                "Please enter at least 2 characters for a city or location name.",
                status_code=400,
                code="invalid_weather_location",
            )

        params = {
            "name": cleaned,
            "count": str(max(1, min(count, 10))),
            "language": "en",
            "format": "json",
        }
        payload = await self._get_json(GEOCODING_API_URL, params=params)
        results = payload.get("results")
        if not isinstance(results, list):
            return []
        return [item for item in results if isinstance(item, dict)]

    async def fetch_forecast(self, latitude: float, longitude: float) -> dict[str, Any]:
        """Fetch current conditions, hourly outlook, and 7-day forecast from Open-Meteo."""
        if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
            raise AppError(
                "Coordinates must be valid latitude (-90..90) and longitude (-180..180).",
                status_code=400,
                code="invalid_coordinates",
            )

        params = {
            "latitude": f"{latitude:.4f}",
            "longitude": f"{longitude:.4f}",
            "current": (
                "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,"
                "precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m"
            ),
            "hourly": (
                "temperature_2m,precipitation_probability,precipitation,weather_code,is_day"
            ),
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "precipitation_sum,precipitation_probability_max"
            ),
            "forecast_days": "7",
            "timezone": "auto",
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "precipitation_unit": "mm",
        }
        return await self._get_json(FORECAST_API_URL, params=params)

    async def _get_json(self, url: str, params: dict[str, str]) -> dict[str, Any]:
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(self._timeout_seconds, connect=3.0),
                transport=self._transport,
                follow_redirects=False,
            ) as client:
                response = await client.get(
                    url,
                    params=params,
                    headers={"Accept": "application/json"},
                )
        except httpx.TimeoutException as exc:
            logger.warning("Open-Meteo request timed out after %.1fs", self._timeout_seconds)
            raise ExternalSearchError(
                "Weather service timed out while contacting Open-Meteo.",
                status_code=504,
                code="weather_timeout",
            ) from exc
        except httpx.RequestError as exc:
            logger.warning("Failed to connect to Open-Meteo: %s", exc)
            raise ExternalSearchError(
                "Unable to reach the Open-Meteo weather service. Check your internet connection.",
                status_code=502,
                code="weather_connection_error",
            ) from exc

        if response.status_code >= 400:
            raise ExternalSearchError(
                f"Open-Meteo returned HTTP {response.status_code}.",
                status_code=502,
                code="weather_http_error",
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise ExternalSearchError(
                "Open-Meteo returned an invalid JSON response.",
                status_code=502,
                code="weather_invalid_response",
            ) from exc

        if not isinstance(payload, dict):
            raise ExternalSearchError(
                "Open-Meteo returned an unexpected payload.",
                status_code=502,
                code="weather_invalid_response",
            )
        if payload.get("error"):
            reason = str(payload.get("reason") or "Open-Meteo API rejected the request.")
            raise ExternalSearchError(
                reason,
                status_code=502,
                code="weather_provider_error",
            )
        return payload
