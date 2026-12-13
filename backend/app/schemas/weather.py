"""Pydantic schemas for Open-Meteo geocoding, current weather, and 7-day forecasts."""

from typing import Literal

from pydantic import BaseModel

WeatherTimeframe = Literal["current", "today", "tomorrow", "7-day"]
WeatherFocusMetric = Literal["general", "temperature", "humidity", "rain", "wind"]
WeatherLocationSource = Literal["query", "geolocation", "manual"]


class WeatherLocationSchema(BaseModel):
    """Resolved geographic location metadata for weather display."""

    name: str
    admin1: str | None = None
    country: str | None = None
    display_name: str
    latitude: float
    longitude: float
    timezone: str
    source: WeatherLocationSource = "query"


class WeatherQueryContextSchema(BaseModel):
    """Parsed user intent metadata for highlighting relevant weather metrics."""

    timeframe: WeatherTimeframe = "current"
    focus_metric: WeatherFocusMetric = "general"
    location_explicit: bool = True


class CurrentWeatherSchema(BaseModel):
    """Real-time weather observation from Open-Meteo."""

    time: str
    temperature_c: float
    apparent_temperature_c: float
    temp_min_c: float | None = None
    temp_max_c: float | None = None
    humidity_percent: int | None = None
    precipitation_mm: float = 0.0
    rain_mm: float = 0.0
    precipitation_probability: int | None = None
    wind_speed_kmh: float
    wind_direction_deg: int | None = None
    wind_compass: str = "N"
    weather_code: int
    condition: str
    icon: str
    is_day: bool = True


class HourlyForecastItemSchema(BaseModel):
    """Single hourly forecast slot from Open-Meteo."""

    time: str
    temperature_c: float
    precipitation_probability: int | None = None
    precipitation_mm: float = 0.0
    weather_code: int
    condition: str
    icon: str
    is_day: bool = True


class DailyForecastItemSchema(BaseModel):
    """Single daily forecast slot across the 7-day outlook."""

    date: str
    temp_min_c: float
    temp_max_c: float
    precipitation_sum_mm: float = 0.0
    precipitation_probability_max: int | None = None
    weather_code: int
    condition: str
    icon: str


class WeatherResponseSchema(BaseModel):
    """Structured weather payload returned by /api/weather and unified search."""

    provider: Literal["Open-Meteo"] = "Open-Meteo"
    attribution_url: str = "https://open-meteo.com/"
    location: WeatherLocationSchema
    query_context: WeatherQueryContextSchema
    current: CurrentWeatherSchema
    hourly: list[HourlyForecastItemSchema]
    daily: list[DailyForecastItemSchema]
    cached: bool = False
    fetched_at: str
    duration_ms: int


class WeatherLocationCandidateSchema(BaseModel):
    """City candidate returned by /api/weather/locations."""

    name: str
    admin1: str | None = None
    country: str | None = None
    display_name: str
    latitude: float
    longitude: float
    timezone: str | None = None


class WeatherLocationSearchResponse(BaseModel):
    """Response payload for GET /api/weather/locations."""

    query: str
    locations: list[WeatherLocationCandidateSchema]


class WeatherPromptSchema(BaseModel):
    """Signal returned when a weather query omits a location."""

    detected: bool = True
    timeframe: WeatherTimeframe = "current"
    focus_metric: WeatherFocusMetric = "general"
    needs_location: bool = True


class WeatherErrorSchema(BaseModel):
    """Non-fatal error detail when weather lookup fails for a query."""

    code: str
    message: str
    attempted_location: str | None = None
