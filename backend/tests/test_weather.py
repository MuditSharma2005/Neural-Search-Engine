"""Tests for Open-Meteo weather adapter, intent detection, TTL caching, privacy, and endpoints."""

import logging
from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.main import create_app
from app.services.weather_intent import detect_weather_intent


def _sample_forecast_payload() -> dict:
    hourly_times = [f"2026-12-12T{h:02d}:00" for h in range(24)] + [
        f"2026-12-13T{h:02d}:00" for h in range(24)
    ]
    return {
        "latitude": 26.92,
        "longitude": 75.79,
        "timezone": "Asia/Kolkata",
        "current": {
            "time": "2026-12-12T11:30",
            "temperature_2m": 22.1,
            "relative_humidity_2m": 56,
            "apparent_temperature": 22.2,
            "is_day": 1,
            "precipitation": 0.2,
            "rain": 0.2,
            "weather_code": 51,
            "wind_speed_10m": 6.2,
            "wind_direction_10m": 319,
        },
        "hourly": {
            "time": hourly_times,
            "temperature_2m": [20.0 + (i % 8) for i in range(48)],
            "precipitation_probability": [15 + (i % 5) * 10 for i in range(48)],
            "precipitation": [0.1 if i % 3 == 0 else 0.0 for i in range(48)],
            "weather_code": [51 if i % 4 == 0 else 1 for i in range(48)],
            "is_day": [1 if 6 <= (i % 24) <= 18 else 0 for i in range(48)],
        },
        "daily": {
            "time": [f"2026-12-{12 + d:02d}" for d in range(7)],
            "weather_code": [51, 2, 0, 1, 61, 3, 0],
            "temperature_2m_max": [25.0, 26.2, 27.1, 26.5, 24.0, 23.5, 25.8],
            "temperature_2m_min": [12.0, 13.1, 13.4, 12.8, 14.0, 11.9, 12.2],
            "precipitation_sum": [0.4, 0.0, 0.0, 0.0, 4.5, 0.2, 0.0],
            "precipitation_probability_max": [35, 10, 5, 10, 80, 25, 5],
        },
    }


def test_weather_intent_detection_examples_and_exclusions() -> None:
    """Verify natural-language weather parsing extracts location/timeframe without false positives."""
    cases = [
        ("Weather in Jaipur", True, "Jaipur", "current", "general"),
        ("Temperature in Delhi", True, "Delhi", "current", "temperature"),
        ("Weather in Mumbai tomorrow", True, "Mumbai", "tomorrow", "general"),
        ("7-day weather forecast in London", True, "London", "7-day", "general"),
        ("Is it going to rain in Jaipur today?", True, "Jaipur", "today", "rain"),
        ("Humidity in Bengaluru", True, "Bengaluru", "current", "humidity"),
        ("Will it rain today?", True, None, "today", "rain"),
        ("Weather tomorrow", True, None, "tomorrow", "general"),
        ("weather api python", False, None, "current", "general"),
        ("how does weather forecasting work", False, None, "current", "general"),
        ("python tutorial", False, None, "current", "general"),
    ]

    for query, expected_is_weather, exp_loc, exp_tf, exp_metric in cases:
        intent = detect_weather_intent(query)
        assert intent.is_weather is expected_is_weather, query
        if expected_is_weather:
            assert intent.location == exp_loc, query
            assert intent.timeframe == exp_tf, query
            assert intent.focus_metric == exp_metric, query


def test_weather_endpoint_schema_caching_and_refresh(tmp_path: Path) -> None:
    """Verify /api/weather parses Open-Meteo payloads, caches cleanly, and supports refresh."""
    weather_requests: list[httpx.Request] = []

    def weather_handler(request: httpx.Request) -> httpx.Response:
        weather_requests.append(request)
        if "geocoding-api.open-meteo.com" in str(request.url):
            name = request.url.params.get("name", "")
            if "unknown" in name.lower():
                return httpx.Response(200, json={"generationtime_ms": 0.5})
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "name": "Jaipur",
                            "admin1": "Rajasthan",
                            "country": "India",
                            "latitude": 26.91962,
                            "longitude": 75.78781,
                            "timezone": "Asia/Kolkata",
                        }
                    ]
                },
            )
        return httpx.Response(200, json=_sample_forecast_payload())

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "weather.db"),
        searxng_url="http://searxng.local:8080",
    )
    app = create_app(settings)
    app.state.weather_transport = httpx.MockTransport(weather_handler)

    with TestClient(app) as client:
        # 1. First call fetches Geocoding + Forecast from Open-Meteo
        res = client.get("/api/weather", params={"location": "Jaipur"})
        assert res.status_code == 200
        data = res.json()
        assert data["provider"] == "Open-Meteo"
        assert data["location"]["display_name"] == "Jaipur, Rajasthan, India"
        assert data["current"]["temperature_c"] == 22.1
        assert data["current"]["humidity_percent"] == 56
        assert data["current"]["wind_compass"] == "NW"
        assert len(data["hourly"]) == 24
        assert len(data["daily"]) == 7
        assert data["cached"] is False
        assert len(weather_requests) == 2

        # 2. Second call hits short-lived TTL cache (no new Open-Meteo requests)
        cached_res = client.get("/api/weather", params={"location": "Jaipur"})
        assert cached_res.status_code == 200
        assert cached_res.json()["cached"] is True
        assert len(weather_requests) == 2

        # 3. Refresh=true bypasses cache
        refresh_res = client.get("/api/weather", params={"location": "Jaipur", "refresh": "true"})
        assert refresh_res.status_code == 200
        assert refresh_res.json()["cached"] is False
        assert len(weather_requests) == 4

        # 4. Location search endpoint returns candidates
        loc_res = client.get("/api/weather/locations", params={"q": "Jaipur"})
        assert loc_res.status_code == 200
        assert loc_res.json()["locations"][0]["name"] == "Jaipur"

        # 5. Unknown location returns 404 cleanly
        missing_res = client.get("/api/weather", params={"location": "UnknownCity999"})
        assert missing_res.status_code == 404
        assert missing_res.json()["code"] == "weather_location_not_found"

        # 6. Invalid coordinates rejected with 422
        bad_coords = client.get("/api/weather", params={"lat": 120.0, "lon": 75.0})
        assert bad_coords.status_code == 422


def test_unified_search_weather_routing_timeout_and_privacy(
    tmp_path: Path, caplog
) -> None:
    """Verify hybrid weather routing, missing-location prompt, timeout resilience, and privacy."""
    searxng_calls: list[httpx.Request] = []
    weather_calls: list[httpx.Request] = []

    def searxng_handler(request: httpx.Request) -> httpx.Response:
        searxng_calls.append(request)
        return httpx.Response(200, json={"query": "ok", "results": []})

    def weather_handler(request: httpx.Request) -> httpx.Response:
        weather_calls.append(request)
        if "timeoutcity" in str(request.url).lower():
            raise httpx.ReadTimeout("Simulated Open-Meteo timeout", request=request)
        if "geocoding-api.open-meteo.com" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "name": "Delhi",
                            "admin1": "Delhi",
                            "country": "India",
                            "latitude": 28.65,
                            "longitude": 77.23,
                            "timezone": "Asia/Kolkata",
                        }
                    ]
                },
            )
        return httpx.Response(200, json=_sample_forecast_payload())

    settings = Settings(
        environment="test",
        database_path=str(tmp_path / "weather_hybrid.db"),
        searxng_url="http://searxng.local:8080",
        log_search_queries=False,
    )
    app = create_app(settings)
    app.state.searxng_transport = httpx.MockTransport(searxng_handler)
    app.state.weather_transport = httpx.MockTransport(weather_handler)

    with caplog.at_level(logging.INFO):
        with TestClient(app) as client:
            # 1. Explicit weather query returns weather alongside search
            res = client.get("/api/search", params={"q": "Temperature in Delhi", "type": "all"})
            assert res.status_code == 200
            body = res.json()
            assert body["weather"]["location"]["name"] == "Delhi"
            assert body["weather"]["query_context"]["focus_metric"] == "temperature"

            # 2. Locationless weather query returns weather_prompt without hitting Open-Meteo
            calls_before = len(weather_calls)
            prompt_res = client.get(
                "/api/search", params={"q": "Is it going to rain today?", "type": "all"}
            )
            assert prompt_res.status_code == 200
            assert prompt_res.json()["weather"] is None
            assert prompt_res.json()["weather_prompt"]["needs_location"] is True
            assert len(weather_calls) == calls_before

            # 3. Non-weather query never contacts Open-Meteo
            normal_res = client.get(
                "/api/search", params={"q": "weather api python", "type": "all"}
            )
            assert normal_res.status_code == 200
            assert normal_res.json()["weather"] is None
            assert normal_res.json()["weather_prompt"] is None
            assert len(weather_calls) == calls_before

            # 4. Personal-only search never hits Open-Meteo
            personal_res = client.get(
                "/api/search", params={"q": "Weather in Delhi", "type": "personal"}
            )
            assert personal_res.status_code == 200
            assert personal_res.json()["weather"] is None
            assert len(weather_calls) == calls_before

            # 5. Open-Meteo timeout degrades gracefully via weather_error
            timeout_res = client.get(
                "/api/search", params={"q": "Weather in TimeoutCity", "type": "all"}
            )
            assert timeout_res.status_code == 200
            assert timeout_res.json()["weather"] is None
            assert timeout_res.json()["weather_error"]["code"] == "weather_timeout"

            # 6. Coordinate query parameters are redacted from logs
            logging.getLogger("uvicorn.access").info(
                "GET /api/weather?lat=26.9123&lon=75.7878 200"
            )

    logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "26.9123" not in logs
    assert "75.7878" not in logs
