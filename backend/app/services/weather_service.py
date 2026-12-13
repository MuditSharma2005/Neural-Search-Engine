"""Modular weather service with Open-Meteo integration and privacy-safe TTL caching."""

from datetime import datetime, timezone
import logging
import time
from typing import Any

from app.adapters.open_meteo_adapter import (
    OpenMeteoAdapter,
    degrees_to_compass,
    describe_wmo_code,
    format_location_display_name,
)
from app.core.exceptions import AppError
from app.schemas.weather import (
    CurrentWeatherSchema,
    DailyForecastItemSchema,
    HourlyForecastItemSchema,
    WeatherFocusMetric,
    WeatherLocationCandidateSchema,
    WeatherLocationSchema,
    WeatherLocationSource,
    WeatherQueryContextSchema,
    WeatherResponseSchema,
    WeatherTimeframe,
)

logger = logging.getLogger(__name__)


class WeatherTtlCache:
    """In-memory bounded TTL cache for short-lived weather forecasts (no disk persistence)."""

    def __init__(self, ttl_seconds: float = 600.0, max_entries: int = 128) -> None:
        self._ttl_seconds = max(30.0, ttl_seconds)
        self._max_entries = max(8, max_entries)
        self._store: dict[str, tuple[float, WeatherResponseSchema]] = {}

    def get(self, key: str) -> WeatherResponseSchema | None:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.monotonic() >= expires_at:
            self._store.pop(key, None)
            return None
        return value.model_copy(update={"cached": True})

    def set(self, key: str, value: WeatherResponseSchema) -> None:
        if len(self._store) >= self._max_entries:
            oldest_key = min(self._store, key=lambda k: self._store[k][0])
            self._store.pop(oldest_key, None)
        self._store[key] = (time.monotonic() + self._ttl_seconds, value)


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value) if value is not None else default
    except (TypeError, ValueError):
        return default


def _safe_int(value: Any) -> int | None:
    try:
        return int(round(float(value))) if value is not None else None
    except (TypeError, ValueError):
        return None


def _list_at(values: Any, index: int) -> Any:
    if isinstance(values, list) and 0 <= index < len(values):
        return values[index]
    return None


class WeatherService:
    """Fetches, normalizes, and caches Open-Meteo weather forecasts."""

    def __init__(
        self,
        adapter: OpenMeteoAdapter,
        cache: WeatherTtlCache | None = None,
    ) -> None:
        self._adapter = adapter
        self._cache = cache or WeatherTtlCache()

    async def search_locations(self, query: str, limit: int = 5) -> list[WeatherLocationCandidateSchema]:
        """Return candidate cities matching a partial location name."""
        raw_results = await self._adapter.geocode(query, count=limit)
        candidates: list[WeatherLocationCandidateSchema] = []
        for item in raw_results:
            name = str(item.get("name") or "").strip()
            lat = item.get("latitude")
            lon = item.get("longitude")
            if not name or lat is None or lon is None:
                continue
            admin1 = str(item["admin1"]).strip() if item.get("admin1") else None
            country = str(item["country"]).strip() if item.get("country") else None
            tz = str(item["timezone"]).strip() if item.get("timezone") else None
            candidates.append(
                WeatherLocationCandidateSchema(
                    name=name,
                    admin1=admin1,
                    country=country,
                    display_name=format_location_display_name(name, admin1, country),
                    latitude=float(lat),
                    longitude=float(lon),
                    timezone=tz,
                )
            )
        return candidates

    async def get_weather(
        self,
        *,
        location: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        source: WeatherLocationSource = "query",
        timeframe: WeatherTimeframe = "current",
        focus_metric: WeatherFocusMetric = "general",
        location_explicit: bool = True,
        location_label: str | None = None,
        refresh: bool = False,
    ) -> WeatherResponseSchema:
        """Resolve location (if needed) and fetch normalized current, hourly, and 7-day weather."""
        started = time.perf_counter()

        resolved_loc: WeatherLocationSchema
        if location is not None and location.strip():
            cleaned_loc = " ".join(location.split()).strip()
            cache_key = f"loc:{cleaned_loc.casefold()}"
            if not refresh:
                cached = self._cache.get(cache_key)
                if cached is not None:
                    return cached.model_copy(
                        update={
                            "query_context": WeatherQueryContextSchema(
                                timeframe=timeframe,
                                focus_metric=focus_metric,
                                location_explicit=location_explicit,
                            ),
                            "duration_ms": max(1, round((time.perf_counter() - started) * 1000)),
                        }
                    )

            matches = await self._adapter.geocode(cleaned_loc, count=1)
            if not matches:
                raise AppError(
                    f"No weather location found matching '{cleaned_loc}'.",
                    status_code=404,
                    code="weather_location_not_found",
                )
            top = matches[0]
            name = str(top.get("name") or cleaned_loc)
            admin1 = str(top["admin1"]).strip() if top.get("admin1") else None
            country = str(top["country"]).strip() if top.get("country") else None
            lat = float(top["latitude"])
            lon = float(top["longitude"])
            tz = str(top.get("timezone") or "auto")
            resolved_loc = WeatherLocationSchema(
                name=name,
                admin1=admin1,
                country=country,
                display_name=format_location_display_name(name, admin1, country),
                latitude=round(lat, 2),
                longitude=round(lon, 2),
                timezone=tz,
                source=source,
            )
            raw_forecast = await self._adapter.fetch_forecast(lat, lon)
        elif latitude is not None and longitude is not None:
            if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
                raise AppError(
                    "Invalid latitude or longitude coordinates.",
                    status_code=400,
                    code="invalid_coordinates",
                )
            # Round coordinates to ~1.1km city resolution for ephemeral cache & response privacy.
            rounded_lat = round(latitude, 2)
            rounded_lon = round(longitude, 2)
            cache_key = f"geo:{rounded_lat:.2f},{rounded_lon:.2f}"
            if not refresh:
                cached = self._cache.get(cache_key)
                if cached is not None:
                    return cached.model_copy(
                        update={
                            "query_context": WeatherQueryContextSchema(
                                timeframe=timeframe,
                                focus_metric=focus_metric,
                                location_explicit=location_explicit,
                            ),
                            "duration_ms": max(1, round((time.perf_counter() - started) * 1000)),
                        }
                    )

            raw_forecast = await self._adapter.fetch_forecast(latitude, longitude)
            tz = str(raw_forecast.get("timezone") or "Local")
            label = (location_label or "").strip() or "Current Location"
            resolved_loc = WeatherLocationSchema(
                name=label,
                display_name=label,
                latitude=rounded_lat,
                longitude=rounded_lon,
                timezone=tz,
                source=source,
            )
        else:
            raise AppError(
                "Either a city/location name or valid coordinates must be provided.",
                status_code=400,
                code="missing_weather_location",
            )

        response = self._build_weather_response(
            raw_forecast=raw_forecast,
            resolved_loc=resolved_loc,
            timeframe=timeframe,
            focus_metric=focus_metric,
            location_explicit=location_explicit,
            duration_ms=max(1, round((time.perf_counter() - started) * 1000)),
        )
        self._cache.set(cache_key, response)
        return response

    def _build_weather_response(
        self,
        *,
        raw_forecast: dict[str, Any],
        resolved_loc: WeatherLocationSchema,
        timeframe: WeatherTimeframe,
        focus_metric: WeatherFocusMetric,
        location_explicit: bool,
        duration_ms: int,
    ) -> WeatherResponseSchema:
        current_raw = raw_forecast.get("current") or {}
        hourly_raw = raw_forecast.get("hourly") or {}
        daily_raw = raw_forecast.get("daily") or {}

        timezone_name = str(raw_forecast.get("timezone") or resolved_loc.timezone or "UTC")
        updated_loc = resolved_loc.model_copy(update={"timezone": timezone_name})

        # Parse 7-day forecast first so we can populate today's min/max temperature cleanly.
        daily_dates = daily_raw.get("time") or []
        daily_items: list[DailyForecastItemSchema] = []
        for idx, day_str in enumerate(daily_dates[:7]):
            wmo = _safe_int(_list_at(daily_raw.get("weather_code"), idx)) or 0
            condition, icon = describe_wmo_code(wmo)
            daily_items.append(
                DailyForecastItemSchema(
                    date=str(day_str),
                    temp_min_c=round(_safe_float(_list_at(daily_raw.get("temperature_2m_min"), idx)), 1),
                    temp_max_c=round(_safe_float(_list_at(daily_raw.get("temperature_2m_max"), idx)), 1),
                    precipitation_sum_mm=round(
                        _safe_float(_list_at(daily_raw.get("precipitation_sum"), idx)), 2
                    ),
                    precipitation_probability_max=_safe_int(
                        _list_at(daily_raw.get("precipitation_probability_max"), idx)
                    ),
                    weather_code=wmo,
                    condition=condition,
                    icon=icon,
                )
            )

        # Parse hourly slots starting from the current local time onward (up to 24 hours).
        current_time_str = str(current_raw.get("time") or "")
        current_hour_prefix = current_time_str[:13]  # YYYY-MM-DDTHH
        hourly_times = hourly_raw.get("time") or []
        start_idx = 0
        if current_hour_prefix and isinstance(hourly_times, list):
            for idx, ts in enumerate(hourly_times):
                if str(ts)[:13] >= current_hour_prefix:
                    start_idx = idx
                    break

        hourly_items: list[HourlyForecastItemSchema] = []
        current_precip_prob: int | None = None
        for idx in range(start_idx, min(start_idx + 24, len(hourly_times))):
            wmo = _safe_int(_list_at(hourly_raw.get("weather_code"), idx)) or 0
            condition, icon = describe_wmo_code(wmo)
            prob = _safe_int(_list_at(hourly_raw.get("precipitation_probability"), idx))
            if idx == start_idx:
                current_precip_prob = prob
            is_day_val = _list_at(hourly_raw.get("is_day"), idx)
            hourly_items.append(
                HourlyForecastItemSchema(
                    time=str(hourly_times[idx]),
                    temperature_c=round(_safe_float(_list_at(hourly_raw.get("temperature_2m"), idx)), 1),
                    precipitation_probability=prob,
                    precipitation_mm=round(
                        _safe_float(_list_at(hourly_raw.get("precipitation"), idx)), 2
                    ),
                    weather_code=wmo,
                    condition=condition,
                    icon=icon,
                    is_day=bool(is_day_val) if is_day_val is not None else True,
                )
            )

        current_wmo = _safe_int(current_raw.get("weather_code")) or 0
        current_cond, current_icon = describe_wmo_code(current_wmo)
        wind_deg = _safe_int(current_raw.get("wind_direction_10m"))
        today_min = daily_items[0].temp_min_c if daily_items else None
        today_max = daily_items[0].temp_max_c if daily_items else None

        current_schema = CurrentWeatherSchema(
            time=current_time_str or datetime.now(timezone.utc).isoformat(),
            temperature_c=round(_safe_float(current_raw.get("temperature_2m")), 1),
            apparent_temperature_c=round(
                _safe_float(current_raw.get("apparent_temperature")), 1
            ),
            temp_min_c=today_min,
            temp_max_c=today_max,
            humidity_percent=_safe_int(current_raw.get("relative_humidity_2m")),
            precipitation_mm=round(_safe_float(current_raw.get("precipitation")), 2),
            rain_mm=round(_safe_float(current_raw.get("rain")), 2),
            precipitation_probability=current_precip_prob,
            wind_speed_kmh=round(_safe_float(current_raw.get("wind_speed_10m")), 1),
            wind_direction_deg=wind_deg,
            wind_compass=degrees_to_compass(wind_deg),
            weather_code=current_wmo,
            condition=current_cond,
            icon=current_icon,
            is_day=bool(current_raw.get("is_day", 1)),
        )

        return WeatherResponseSchema(
            location=updated_loc,
            query_context=WeatherQueryContextSchema(
                timeframe=timeframe,
                focus_metric=focus_metric,
                location_explicit=location_explicit,
            ),
            current=current_schema,
            hourly=hourly_items,
            daily=daily_items,
            cached=False,
            fetched_at=datetime.now(timezone.utc).isoformat(),
            duration_ms=duration_ms,
        )
