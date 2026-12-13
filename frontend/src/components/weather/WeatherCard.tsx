import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  convertTemperature,
  formatTemperature,
  formatWindSpeed,
  weatherService,
} from "../../services/weatherService";
import type {
  TemperatureUnit,
  WeatherData,
  WeatherError,
  WeatherLocationCandidate,
  WeatherPrompt,
} from "../../types/weather";
import { WeatherIcon } from "./WeatherIcon";

const WEATHER_UNIT_STORAGE_KEY = "neural_search.weather_unit";

function readInitialUnit(): TemperatureUnit {
  try {
    const saved = window.localStorage.getItem(WEATHER_UNIT_STORAGE_KEY);
    if (saved === "fahrenheit" || saved === "celsius") return saved;
  } catch {
    // Ignore storage access failures.
  }
  return "celsius";
}

function formatHourLabel(isoTime: string, index: number): string {
  if (index === 0) return "Now";
  const timePart = isoTime.split("T")[1];
  if (!timePart) return isoTime;
  const hourNum = Number(timePart.slice(0, 2));
  if (!Number.isFinite(hourNum)) return timePart.slice(0, 5);
  const period = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 || 12;
  return `${hour12} ${period}`;
}

function formatDayLabel(dateStr: string, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  const parsed = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

interface WeatherCardProps {
  queryKey: string;
  initialWeather?: WeatherData;
  initialPrompt?: WeatherPrompt;
  initialError?: WeatherError;
}

export function WeatherCard({
  queryKey,
  initialWeather,
  initialPrompt,
  initialError,
}: WeatherCardProps) {
  const [unit, setUnit] = useState<TemperatureUnit>(() => readInitialUnit());
  const [weather, setWeather] = useState<WeatherData | null>(initialWeather ?? null);
  const [error, setError] = useState<WeatherError | null>(initialError ?? null);
  const [isLoading, setIsLoading] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationInput, setLocationInput] = useState("");
  const [candidates, setCandidates] = useState<WeatherLocationCandidate[]>([]);
  const [geoDeniedOrUnavailable, setGeoDeniedOrUnavailable] = useState(false);
  const [isRequestingGeo, setIsRequestingGeo] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastPromptKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setWeather(initialWeather ?? null);
    setError(initialError ?? null);
    setIsLoading(false);
    setLocationPickerOpen(Boolean(initialError));
    setLocationInput("");
    setCandidates([]);
    setGeoDeniedOrUnavailable(false);
  }, [queryKey, initialWeather, initialError]);

  const handleUnitChange = (nextUnit: TemperatureUnit) => {
    setUnit(nextUnit);
    try {
      window.localStorage.setItem(WEATHER_UNIT_STORAGE_KEY, nextUnit);
    } catch {
      // Ignore storage access failures.
    }
  };

  const loadWeatherByCoords = useCallback(async (lat: number, lon: number, refresh = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setError(null);

    try {
      const data = await weatherService.fetchWeather(
        { lat, lon, source: "geolocation", refresh },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setWeather(data);
      setLocationPickerOpen(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError({
        code: "weather_fetch_failed",
        message: err instanceof Error ? err.message : "Failed to load weather for your location.",
      });
      setLocationPickerOpen(true);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const loadWeatherByCity = useCallback(
    async (cityName: string, refresh = false) => {
      const cleaned = cityName.trim();
      if (cleaned.length < 2) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);
      setError(null);

      try {
        const data = await weatherService.fetchWeather(
          { location: cleaned, source: "manual", refresh },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setWeather(data);
        setLocationPickerOpen(false);
        setCandidates([]);
        setLocationInput("");
      } catch (err) {
        if (controller.signal.aborted) return;
        setError({
          code: "weather_location_error",
          message: err instanceof Error ? err.message : "Unable to load weather for that location.",
          attemptedLocation: cleaned,
        });
        setLocationPickerOpen(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const requestBrowserLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoDeniedOrUnavailable(true);
      setLocationPickerOpen(true);
      return;
    }

    setIsRequestingGeo(true);
    setGeoDeniedOrUnavailable(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsRequestingGeo(false);
        void loadWeatherByCoords(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setIsRequestingGeo(false);
        setGeoDeniedOrUnavailable(true);
        setLocationPickerOpen(true);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  }, [loadWeatherByCoords]);

  // Trigger optional browser geolocation permission once when weather query lacks a city.
  useEffect(() => {
    if (!initialPrompt?.needsLocation || initialWeather || initialError) return;
    if (lastPromptKeyRef.current === queryKey) return;
    lastPromptKeyRef.current = queryKey;
    requestBrowserLocation();
  }, [queryKey, initialPrompt, initialWeather, initialError, requestBrowserLocation]);

  // Fetch matching city suggestions when user types into the manual location selector.
  useEffect(() => {
    const cleaned = locationInput.trim();
    if (!locationPickerOpen || cleaned.length < 2) {
      setCandidates([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void weatherService
        .searchLocations(cleaned, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setCandidates(res);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setCandidates([]);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [locationInput, locationPickerOpen]);

  const handleRefresh = () => {
    if (!weather) {
      if (error?.attemptedLocation) {
        void loadWeatherByCity(error.attemptedLocation, true);
      }
      return;
    }
    if (weather.location.source === "geolocation") {
      void loadWeatherByCoords(weather.location.latitude, weather.location.longitude, true);
    } else {
      void loadWeatherByCity(weather.location.name, true);
    }
  };

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (locationInput.trim().length >= 2) {
      void loadWeatherByCity(locationInput);
    }
  };

  const handleSelectCandidate = (candidate: WeatherLocationCandidate) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setError(null);

    void weatherService
      .fetchWeather(
        {
          lat: candidate.latitude,
          lon: candidate.longitude,
          source: "manual",
          locationLabel: candidate.displayName,
        },
        controller.signal
      )
      .then((data) => {
        if (controller.signal.aborted) return;
        setWeather(data);
        setLocationPickerOpen(false);
        setLocationInput("");
        setCandidates([]);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError({
          code: "weather_fetch_failed",
          message: err instanceof Error ? err.message : "Failed to fetch weather.",
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });
  };

  const weekTempBounds = useMemo(() => {
    if (!weather || weather.daily.length === 0) {
      return { min: 0, span: 1 };
    }
    const mins = weather.daily.map((d) => d.tempMinC);
    const maxs = weather.daily.map((d) => d.tempMaxC);
    const min = Math.min(...mins);
    const max = Math.max(...maxs);
    return { min, span: Math.max(1, max - min) };
  }, [weather]);

  const hourlyDisplay = useMemo(() => weather?.hourly.slice(0, 12) ?? [], [weather]);

  return (
    <section
      aria-label="Weather forecast"
      className="rounded-2xl border border-cerulean-500/30 bg-white/95 p-5 shadow-lg dark:border-cerulean-500/35 dark:bg-jet-900/90 dark:shadow-[0_14px_40px_-14px_rgba(0,163,224,0.28)]"
    >
      {/* Card Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 pb-3.5 dark:border-jet-800">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center rounded-md border border-cerulean-500/30 bg-cerulean-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-cerulean-700 dark:text-cerulean-300">
            Live Weather
          </span>
          {weather ? (
            <h2 className="text-base sm:text-lg font-semibold text-jet-950 dark:text-white truncate">
              {weather.location.displayName}
            </h2>
          ) : (
            <h2 className="text-base sm:text-lg font-semibold text-jet-950 dark:text-white">
              {isRequestingGeo ? "Detecting location..." : "Select a Weather Location"}
            </h2>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLocationPickerOpen((prev) => !prev)}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 cursor-pointer"
          >
            {locationPickerOpen ? "Hide location" : "Change location"}
          </button>

          <button
            type="button"
            onClick={requestBrowserLocation}
            disabled={isRequestingGeo || isLoading}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 disabled:opacity-50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 cursor-pointer"
          >
            {isRequestingGeo ? "Locating..." : "Use My Location"}
          </button>

          {weather ? (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              aria-label="Refresh weather"
              className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-cerulean-500/50 disabled:opacity-50 dark:border-jet-700 dark:text-zinc-200 dark:hover:border-cerulean-400/50 cursor-pointer"
            >
              {isLoading ? "Refreshing..." : "Refresh"}
            </button>
          ) : null}

          <div
            role="radiogroup"
            aria-label="Temperature unit"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-jet-800 dark:bg-jet-950"
          >
            {(["celsius", "fahrenheit"] as TemperatureUnit[]).map((u) => {
              const selected = unit === u;
              return (
                <button
                  key={u}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleUnitChange(u)}
                  className={`rounded-md px-2 py-0.5 text-xs font-medium transition cursor-pointer ${
                    selected
                      ? "bg-gradient-to-r from-cerulean-600 to-neonrose-500 text-white"
                      : "text-zinc-600 hover:text-jet-950 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {u === "celsius" ? "°C" : "°F"}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Location Picker / Geolocation Denied Fallback */}
      {(locationPickerOpen || (!weather && !isLoading && !isRequestingGeo)) ? (
        <div className="mt-4 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3.5 dark:border-jet-800 dark:bg-jet-950/70 space-y-2.5">
          {geoDeniedOrUnavailable ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Location permission was not granted or is unavailable. Enter a city below to check its weather.
            </p>
          ) : null}

          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={locationInput}
              onChange={(event) => setLocationInput(event.target.value)}
              placeholder="Enter city name (e.g. Jaipur, Delhi, London)..."
              aria-label="Weather location input"
              className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-jet-950 placeholder:text-zinc-400 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={isLoading || locationInput.trim().length < 2}
              className="rounded-lg bg-gradient-to-r from-cerulean-600 to-neonrose-500 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              Get Weather
            </button>
          </form>

          {candidates.length > 0 ? (
            <ul
              aria-label="Matching weather locations"
              className="flex flex-wrap gap-1.5 pt-1"
            >
              {candidates.map((cand) => (
                <li key={`${cand.latitude}-${cand.longitude}-${cand.displayName}`}>
                  <button
                    type="button"
                    onClick={() => handleSelectCandidate(cand)}
                    className="rounded-lg border border-cerulean-500/30 bg-white px-2.5 py-1 text-xs font-medium text-jet-900 hover:border-cerulean-500 dark:bg-jet-900 dark:text-zinc-200 cursor-pointer"
                  >
                    {cand.displayName}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-neonrose-500/35 bg-neonrose-500/10 px-4 py-3 text-xs sm:text-sm text-neonrose-900 dark:text-neonrose-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{error.message}</span>
          {error.attemptedLocation ? (
            <button
              type="button"
              onClick={() => void loadWeatherByCity(error.attemptedLocation!, true)}
              className="rounded-md border border-current/25 px-2.5 py-1 text-xs font-medium cursor-pointer"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Loading Indicator */}
      {isLoading || isRequestingGeo ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading weather data">
          <div className="h-16 rounded-xl bg-zinc-100 dark:bg-jet-850 animate-pulse" />
          <div className="h-20 rounded-xl bg-zinc-100 dark:bg-jet-850 animate-pulse" />
        </div>
      ) : weather ? (
        <div className="mt-5 space-y-6">
          {/* Current Weather Overview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-6 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-cerulean-500/25 bg-cerulean-500/10 dark:bg-jet-850">
                <WeatherIcon
                  icon={weather.current.icon}
                  isDay={weather.current.isDay}
                  size="lg"
                />
              </div>

              <div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-4xl font-bold tracking-tight text-jet-950 dark:text-white">
                    {formatTemperature(weather.current.temperatureC, unit)}
                  </span>
                  <span className="text-sm font-medium text-cerulean-700 dark:text-cerulean-300">
                    {weather.current.condition}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Feels like{" "}
                  <span className="font-medium text-jet-900 dark:text-zinc-200">
                    {formatTemperature(weather.current.apparentTemperatureC, unit)}
                  </span>
                  {weather.current.tempMinC !== undefined &&
                  weather.current.tempMaxC !== undefined ? (
                    <span>
                      {" "}
                      · Low {formatTemperature(weather.current.tempMinC, unit)} / High{" "}
                      {formatTemperature(weather.current.tempMaxC, unit)}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="md:col-span-6 grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-jet-800 dark:bg-jet-950/60">
                <p className="text-zinc-500 dark:text-zinc-400">Humidity</p>
                <p className="mt-1 text-sm font-semibold text-jet-950 dark:text-zinc-100">
                  {weather.current.humidityPercent !== undefined
                    ? `${weather.current.humidityPercent}%`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-jet-800 dark:bg-jet-950/60">
                <p className="text-zinc-500 dark:text-zinc-400">Wind</p>
                <p className="mt-1 text-sm font-semibold text-jet-950 dark:text-zinc-100">
                  {formatWindSpeed(weather.current.windSpeedKmh, unit)}{" "}
                  <span className="text-cerulean-600 dark:text-cerulean-400">
                    {weather.current.windCompass}
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-jet-800 dark:bg-jet-950/60">
                <p className="text-zinc-500 dark:text-zinc-400">Precipitation</p>
                <p className="mt-1 text-sm font-semibold text-jet-950 dark:text-zinc-100">
                  {weather.current.precipitationMm.toFixed(1)} mm
                  {weather.current.precipitationProbability !== undefined ? (
                    <span className="ml-1 text-cerulean-600 dark:text-cerulean-400">
                      ({weather.current.precipitationProbability}%)
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          </div>

          {/* Hourly Forecast Strip */}
          {hourlyDisplay.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Hourly Forecast
              </h3>
              <div className="flex gap-2 overflow-x-auto pb-1.5">
                {hourlyDisplay.map((slot, idx) => (
                  <div
                    key={slot.time}
                    className="flex min-w-[72px] shrink-0 flex-col items-center gap-1 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-2 text-xs dark:border-jet-800 dark:bg-jet-950/60"
                  >
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatHourLabel(slot.time, idx)}
                    </span>
                    <WeatherIcon icon={slot.icon} isDay={slot.isDay} size="sm" />
                    <span className="font-semibold text-jet-950 dark:text-zinc-100">
                      {formatTemperature(slot.temperatureC, unit)}
                    </span>
                    {slot.precipitationProbability !== undefined ? (
                      <span className="text-[10px] text-cerulean-600 dark:text-cerulean-400">
                        {slot.precipitationProbability}% rain
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 7-Day Forecast List */}
          {weather.daily.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                7-Day Forecast
              </h3>
              <div className="divide-y divide-zinc-200/70 rounded-xl border border-zinc-200/80 bg-zinc-50/50 dark:divide-jet-800 dark:border-jet-800 dark:bg-jet-950/50">
                {weather.daily.map((day, idx) => {
                  const leftPct = Math.max(
                    0,
                    ((day.tempMinC - weekTempBounds.min) / weekTempBounds.span) * 100
                  );
                  const widthPct = Math.max(
                    8,
                    ((day.tempMaxC - day.tempMinC) / weekTempBounds.span) * 100
                  );

                  return (
                    <div
                      key={day.date}
                      className="grid grid-cols-12 items-center gap-2 px-3.5 py-2 text-xs sm:text-sm"
                    >
                      <span className="col-span-3 sm:col-span-2 font-medium text-jet-950 dark:text-zinc-100">
                        {formatDayLabel(day.date, idx)}
                      </span>

                      <div className="col-span-4 sm:col-span-4 flex items-center gap-2 min-w-0">
                        <WeatherIcon icon={day.icon} size="sm" />
                        <span className="truncate text-zinc-600 dark:text-zinc-300">
                          {day.condition}
                        </span>
                      </div>

                      <div className="col-span-2 text-right text-[11px] text-cerulean-700 dark:text-cerulean-400">
                        {day.precipitationProbabilityMax !== undefined
                          ? `${day.precipitationProbabilityMax}%`
                          : "—"}
                      </div>

                      <div className="col-span-3 sm:col-span-4 flex items-center justify-end gap-2">
                        <span className="w-9 text-right text-zinc-500 dark:text-zinc-400">
                          {convertTemperature(day.tempMinC, unit)}°
                        </span>
                        <div className="hidden sm:block relative h-1.5 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-jet-800">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-cerulean-500 to-neonrose-500"
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.min(100 - leftPct, widthPct)}%`,
                            }}
                          />
                        </div>
                        <span className="w-9 text-right font-semibold text-jet-950 dark:text-zinc-100">
                          {convertTemperature(day.tempMaxC, unit)}°
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Attribution Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>
              Weather data provided by{" "}
              <a
                href={weather.attributionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-cerulean-700 hover:underline dark:text-cerulean-400"
              >
                Open-Meteo
              </a>
            </span>
            <span>
              Timezone: {weather.location.timezone}
              {weather.cached ? " · Cached" : ""}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
