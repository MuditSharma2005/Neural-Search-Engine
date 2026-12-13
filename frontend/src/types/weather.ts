export type TemperatureUnit = "celsius" | "fahrenheit";
export type WeatherTimeframe = "current" | "today" | "tomorrow" | "7-day";
export type WeatherFocusMetric = "general" | "temperature" | "humidity" | "rain" | "wind";
export type WeatherLocationSource = "query" | "geolocation" | "manual";

export interface WeatherLocation {
  name: string;
  admin1?: string;
  country?: string;
  displayName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: WeatherLocationSource;
}

export interface WeatherQueryContext {
  timeframe: WeatherTimeframe;
  focusMetric: WeatherFocusMetric;
  locationExplicit: boolean;
}

export interface CurrentWeather {
  time: string;
  temperatureC: number;
  apparentTemperatureC: number;
  tempMinC?: number;
  tempMaxC?: number;
  humidityPercent?: number;
  precipitationMm: number;
  rainMm: number;
  precipitationProbability?: number;
  windSpeedKmh: number;
  windDirectionDeg?: number;
  windCompass: string;
  weatherCode: number;
  condition: string;
  icon: string;
  isDay: boolean;
}

export interface HourlyForecastItem {
  time: string;
  temperatureC: number;
  precipitationProbability?: number;
  precipitationMm: number;
  weatherCode: number;
  condition: string;
  icon: string;
  isDay: boolean;
}

export interface DailyForecastItem {
  date: string;
  tempMinC: number;
  tempMaxC: number;
  precipitationSumMm: number;
  precipitationProbabilityMax?: number;
  weatherCode: number;
  condition: string;
  icon: string;
}

export interface WeatherData {
  provider: "Open-Meteo";
  attributionUrl: string;
  location: WeatherLocation;
  queryContext: WeatherQueryContext;
  current: CurrentWeather;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  cached: boolean;
  fetchedAt: string;
  durationMs: number;
}

export interface WeatherLocationCandidate {
  name: string;
  admin1?: string;
  country?: string;
  displayName: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherPrompt {
  detected: boolean;
  timeframe: WeatherTimeframe;
  focusMetric: WeatherFocusMetric;
  needsLocation: boolean;
}

export interface WeatherError {
  code: string;
  message: string;
  attemptedLocation?: string;
}
