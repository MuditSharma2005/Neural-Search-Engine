import { apiGet } from "./apiClient";
import type {
  TemperatureUnit,
  WeatherData,
  WeatherFocusMetric,
  WeatherLocationCandidate,
  WeatherLocationSource,
  WeatherTimeframe,
} from "../types/weather";

export interface BackendWeatherPayload {
  provider: "Open-Meteo";
  attribution_url?: string;
  attributionUrl?: string;
  location: {
    name: string;
    admin1?: string | null;
    country?: string | null;
    display_name?: string;
    displayName?: string;
    latitude: number;
    longitude: number;
    timezone: string;
    source?: WeatherLocationSource;
  };
  query_context?: {
    timeframe?: WeatherTimeframe;
    focus_metric?: WeatherFocusMetric;
    location_explicit?: boolean;
  };
  queryContext?: {
    timeframe?: WeatherTimeframe;
    focusMetric?: WeatherFocusMetric;
    locationExplicit?: boolean;
  };
  current: {
    time: string;
    temperature_c?: number;
    temperatureC?: number;
    apparent_temperature_c?: number;
    apparentTemperatureC?: number;
    temp_min_c?: number | null;
    tempMinC?: number | null;
    temp_max_c?: number | null;
    tempMaxC?: number | null;
    humidity_percent?: number | null;
    humidityPercent?: number | null;
    precipitation_mm?: number;
    precipitationMm?: number;
    rain_mm?: number;
    rainMm?: number;
    precipitation_probability?: number | null;
    precipitationProbability?: number | null;
    wind_speed_kmh?: number;
    windSpeedKmh?: number;
    wind_direction_deg?: number | null;
    windDirectionDeg?: number | null;
    wind_compass?: string;
    windCompass?: string;
    weather_code?: number;
    weatherCode?: number;
    condition: string;
    icon: string;
    is_day?: boolean;
    isDay?: boolean;
  };
  hourly: Array<{
    time: string;
    temperature_c?: number;
    temperatureC?: number;
    precipitation_probability?: number | null;
    precipitationProbability?: number | null;
    precipitation_mm?: number;
    precipitationMm?: number;
    weather_code?: number;
    weatherCode?: number;
    condition: string;
    icon: string;
    is_day?: boolean;
    isDay?: boolean;
  }>;
  daily: Array<{
    date: string;
    temp_min_c?: number;
    tempMinC?: number;
    temp_max_c?: number;
    tempMaxC?: number;
    precipitation_sum_mm?: number;
    precipitationSumMm?: number;
    precipitation_probability_max?: number | null;
    precipitationProbabilityMax?: number | null;
    weather_code?: number;
    weatherCode?: number;
    condition: string;
    icon: string;
  }>;
  cached?: boolean;
  fetched_at?: string;
  fetchedAt?: string;
  duration_ms?: number;
  durationMs?: number;
}

export function mapWeatherPayload(payload: BackendWeatherPayload): WeatherData {
  const ctx = payload.query_context ?? payload.queryContext ?? {};
  const cur = payload.current;

  return {
    provider: payload.provider ?? "Open-Meteo",
    attributionUrl: payload.attribution_url ?? payload.attributionUrl ?? "https://open-meteo.com/",
    location: {
      name: payload.location.name,
      admin1: payload.location.admin1 ?? undefined,
      country: payload.location.country ?? undefined,
      displayName:
        payload.location.display_name ?? payload.location.displayName ?? payload.location.name,
      latitude: payload.location.latitude,
      longitude: payload.location.longitude,
      timezone: payload.location.timezone,
      source: payload.location.source ?? "query",
    },
    queryContext: {
      timeframe: ctx.timeframe ?? "current",
      focusMetric:
        ("focus_metric" in ctx ? ctx.focus_metric : undefined) ??
        ("focusMetric" in ctx ? ctx.focusMetric : undefined) ??
        "general",
      locationExplicit:
        ("location_explicit" in ctx ? ctx.location_explicit : undefined) ??
        ("locationExplicit" in ctx ? ctx.locationExplicit : undefined) ??
        true,
    },
    current: {
      time: cur.time,
      temperatureC: cur.temperature_c ?? cur.temperatureC ?? 0,
      apparentTemperatureC: cur.apparent_temperature_c ?? cur.apparentTemperatureC ?? 0,
      tempMinC: cur.temp_min_c ?? cur.tempMinC ?? undefined,
      tempMaxC: cur.temp_max_c ?? cur.tempMaxC ?? undefined,
      humidityPercent: cur.humidity_percent ?? cur.humidityPercent ?? undefined,
      precipitationMm: cur.precipitation_mm ?? cur.precipitationMm ?? 0,
      rainMm: cur.rain_mm ?? cur.rainMm ?? 0,
      precipitationProbability:
        cur.precipitation_probability ?? cur.precipitationProbability ?? undefined,
      windSpeedKmh: cur.wind_speed_kmh ?? cur.windSpeedKmh ?? 0,
      windDirectionDeg: cur.wind_direction_deg ?? cur.windDirectionDeg ?? undefined,
      windCompass: cur.wind_compass ?? cur.windCompass ?? "N",
      weatherCode: cur.weather_code ?? cur.weatherCode ?? 0,
      condition: cur.condition,
      icon: cur.icon,
      isDay: cur.is_day ?? cur.isDay ?? true,
    },
    hourly: (payload.hourly ?? []).map((item) => ({
      time: item.time,
      temperatureC: item.temperature_c ?? item.temperatureC ?? 0,
      precipitationProbability:
        item.precipitation_probability ?? item.precipitationProbability ?? undefined,
      precipitationMm: item.precipitation_mm ?? item.precipitationMm ?? 0,
      weatherCode: item.weather_code ?? item.weatherCode ?? 0,
      condition: item.condition,
      icon: item.icon,
      isDay: item.is_day ?? item.isDay ?? true,
    })),
    daily: (payload.daily ?? []).map((item) => ({
      date: item.date,
      tempMinC: item.temp_min_c ?? item.tempMinC ?? 0,
      tempMaxC: item.temp_max_c ?? item.tempMaxC ?? 0,
      precipitationSumMm: item.precipitation_sum_mm ?? item.precipitationSumMm ?? 0,
      precipitationProbabilityMax:
        item.precipitation_probability_max ?? item.precipitationProbabilityMax ?? undefined,
      weatherCode: item.weather_code ?? item.weatherCode ?? 0,
      condition: item.condition,
      icon: item.icon,
    })),
    cached: Boolean(payload.cached),
    fetchedAt: payload.fetched_at ?? payload.fetchedAt ?? new Date().toISOString(),
    durationMs: payload.duration_ms ?? payload.durationMs ?? 0,
  };
}

export function convertTemperature(tempC: number, unit: TemperatureUnit): number {
  if (unit === "fahrenheit") {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

export function formatTemperature(tempC: number, unit: TemperatureUnit): string {
  return `${convertTemperature(tempC, unit)}°${unit === "fahrenheit" ? "F" : "C"}`;
}

export function formatWindSpeed(kmh: number, unit: TemperatureUnit): string {
  if (unit === "fahrenheit") {
    return `${(kmh * 0.621371).toFixed(1)} mph`;
  }
  return `${kmh.toFixed(1)} km/h`;
}

export const weatherService = {
  async fetchWeather(
    params: {
      location?: string;
      lat?: number;
      lon?: number;
      source?: WeatherLocationSource;
      locationLabel?: string;
      refresh?: boolean;
    },
    signal?: AbortSignal
  ): Promise<WeatherData> {
    const query = new URLSearchParams();
    if (params.location) {
      query.set("location", params.location.trim());
    }
    if (params.lat !== undefined && params.lon !== undefined) {
      query.set("lat", String(params.lat));
      query.set("lon", String(params.lon));
    }
    if (params.source) {
      query.set("source", params.source);
    }
    if (params.locationLabel) {
      query.set("location_label", params.locationLabel);
    }
    if (params.refresh) {
      query.set("refresh", "true");
    }

    const { data } = await apiGet<BackendWeatherPayload>(
      `/weather?${query.toString()}`,
      signal,
      8000
    );
    return mapWeatherPayload(data);
  },

  async searchLocations(
    queryText: string,
    signal?: AbortSignal
  ): Promise<WeatherLocationCandidate[]> {
    const query = new URLSearchParams({ q: queryText.trim(), limit: "5" });
    const { data } = await apiGet<{
      query: string;
      locations: Array<{
        name: string;
        admin1?: string | null;
        country?: string | null;
        display_name?: string;
        displayName?: string;
        latitude: number;
        longitude: number;
        timezone?: string | null;
      }>;
    }>(`/weather/locations?${query.toString()}`, signal, 4000);

    return (data.locations ?? []).map((item) => ({
      name: item.name,
      admin1: item.admin1 ?? undefined,
      country: item.country ?? undefined,
      displayName: item.display_name ?? item.displayName ?? item.name,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone ?? undefined,
    }));
  },
};
