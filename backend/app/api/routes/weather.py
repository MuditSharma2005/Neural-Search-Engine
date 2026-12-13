"""Dedicated REST endpoints for live Open-Meteo weather forecasts and city lookup."""

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_weather_service
from app.core.exceptions import ValidationAppError
from app.schemas.weather import (
    WeatherLocationSearchResponse,
    WeatherLocationSource,
    WeatherResponseSchema,
)
from app.services.weather_service import WeatherService

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get(
    "",
    response_model=WeatherResponseSchema,
    summary="Fetch live current weather, hourly, and 7-day forecast from Open-Meteo",
)
async def get_weather(
    location: str | None = Query(
        default=None,
        min_length=2,
        max_length=120,
        description="City or location name to geocode",
    ),
    lat: float | None = Query(
        default=None,
        ge=-90.0,
        le=90.0,
        description="Latitude coordinate (-90 to 90)",
    ),
    lon: float | None = Query(
        default=None,
        ge=-180.0,
        le=180.0,
        description="Longitude coordinate (-180 to 180)",
    ),
    source: WeatherLocationSource = Query(
        default="manual",
        description="Origin of the location parameter",
    ),
    location_label: str | None = Query(
        default=None,
        max_length=120,
        description="Optional display label when coordinates are provided",
    ),
    refresh: bool = Query(
        default=False,
        description="Bypass short-term cache and fetch live Open-Meteo data",
    ),
    service: WeatherService = Depends(get_weather_service),
) -> WeatherResponseSchema:
    """Return current conditions, hourly predictions, and 7-day outlook for a location."""
    has_location = bool(location and location.strip())
    has_coords = lat is not None and lon is not None

    if not has_location and not has_coords:
        raise ValidationAppError(
            "Provide either 'location' or both 'lat' and 'lon' query parameters."
        )

    return await service.get_weather(
        location=location.strip() if location else None,
        latitude=lat,
        longitude=lon,
        source=source,
        location_explicit=has_location,
        location_label=location_label,
        refresh=refresh,
    )


@router.get(
    "/locations",
    response_model=WeatherLocationSearchResponse,
    summary="Search matching cities via Open-Meteo Geocoding API",
)
async def search_weather_locations(
    q: str = Query(..., min_length=2, max_length=100, description="Partial city or location name"),
    limit: int = Query(default=5, ge=1, le=10, description="Maximum matching cities"),
    service: WeatherService = Depends(get_weather_service),
) -> WeatherLocationSearchResponse:
    """Resolve matching geographic candidates for manual location selection."""
    cleaned = " ".join(q.split()).strip()
    if len(cleaned) < 2:
        raise ValidationAppError("Location query 'q' must contain at least 2 characters.")

    candidates = await service.search_locations(cleaned, limit=limit)
    return WeatherLocationSearchResponse(query=cleaned, locations=candidates)
