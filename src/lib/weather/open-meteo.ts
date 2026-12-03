import { z } from "zod";
import { describeWeatherCode, type WeatherIcon } from "./codes";

/**
 * Anbindung an Open-Meteo (https://open-meteo.com) – frei nutzbar ohne API-Schlüssel
 * für nicht-kommerzielle Nutzung. Für kommerziellen Betrieb ist ein API-Plan nötig
 * (siehe docs/INTEGRATIONEN.md).
 */

const forecastResponse = z.object({
  timezone: z.string(),
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    weather_code: z.number(),
    wind_speed_10m: z.number(),
    is_day: z.number(),
  }),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()),
  }),
});

export interface WeatherDay {
  date: string;
  label: string;
  icon: WeatherIcon;
  max: number;
  min: number;
  precipitationProbability: number | null;
}

export interface WeatherForecast {
  current: {
    time: string;
    temperature: number;
    apparentTemperature: number;
    windSpeed: number;
    isDay: boolean;
    label: string;
    icon: WeatherIcon;
  };
  days: WeatherDay[];
  fetchedAt: string;
}

export function buildForecastUrl(latitude: number, longitude: number, timezone: string) {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    timezone,
    forecast_days: "7",
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function parseForecast(json: unknown, now = new Date()): WeatherForecast {
  const data = forecastResponse.parse(json);
  const cur = describeWeatherCode(data.current.weather_code);
  return {
    current: {
      time: data.current.time,
      temperature: data.current.temperature_2m,
      apparentTemperature: data.current.apparent_temperature,
      windSpeed: data.current.wind_speed_10m,
      isDay: data.current.is_day === 1,
      label: cur.label,
      icon: cur.icon,
    },
    days: data.daily.time.map((date, i) => {
      const d = describeWeatherCode(data.daily.weather_code[i]);
      return {
        date,
        label: d.label,
        icon: d.icon,
        max: data.daily.temperature_2m_max[i],
        min: data.daily.temperature_2m_min[i],
        precipitationProbability: data.daily.precipitation_probability_max[i] ?? null,
      };
    }),
    fetchedAt: now.toISOString(),
  };
}

export async function fetchForecast(latitude: number, longitude: number, timezone: string) {
  const res = await fetch(buildForecastUrl(latitude, longitude, timezone), {
    next: { revalidate: 900 },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Open-Meteo antwortet mit Status ${res.status}`);
  return parseForecast(await res.json());
}

// ---------------------------------------------------------------------------
// Ortssuche (Geocoding)
// ---------------------------------------------------------------------------

const geocodeResponse = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        postcodes: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

export interface GeocodeResult {
  id: number;
  name: string;
  detail: string;
  latitude: number;
  longitude: number;
}

export function parseGeocode(json: unknown): GeocodeResult[] {
  const data = geocodeResponse.parse(json);
  return (data.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    detail: [r.postcodes?.[0], r.admin1, r.country].filter(Boolean).join(", "),
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

export async function searchPlaces(query: string) {
  const params = new URLSearchParams({ name: query, count: "6", language: "de", format: "json" });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, {
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Ortssuche antwortet mit Status ${res.status}`);
  return parseGeocode(await res.json());
}
