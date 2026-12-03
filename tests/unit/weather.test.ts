import { describe, expect, it } from "vitest";
import { describeWeatherCode } from "@/lib/weather/codes";
import { buildForecastUrl, parseForecast, parseGeocode } from "@/lib/weather/open-meteo";

// Gekürzte, reale Antwortstruktur der Open-Meteo Forecast API
const forecastFixture = {
  latitude: 48.14,
  longitude: 11.58,
  timezone: "Europe/Berlin",
  current: { time: "2026-12-03T10:00", interval: 900, temperature_2m: 3.4, apparent_temperature: 0.1, weather_code: 3, wind_speed_10m: 11.2, is_day: 1 },
  daily: {
    time: ["2026-12-03", "2026-12-04"],
    weather_code: [3, 61],
    temperature_2m_max: [5.1, 6.8],
    temperature_2m_min: [-1.2, 2.0],
    precipitation_probability_max: [10, null],
  },
};

describe("Open-Meteo", () => {
  it("baut eine Forecast-URL mit Zeitzone und Feldern", () => {
    const url = new URL(buildForecastUrl(48.137154, 11.576124, "Europe/Berlin"));
    expect(url.hostname).toBe("api.open-meteo.com");
    expect(url.searchParams.get("latitude")).toBe("48.1372");
    expect(url.searchParams.get("timezone")).toBe("Europe/Berlin");
    expect(url.searchParams.get("daily")).toContain("temperature_2m_max");
  });

  it("parst die Vorhersage", () => {
    const res = parseForecast(forecastFixture, new Date("2026-12-03T10:05:00Z"));
    expect(res.current).toMatchObject({ temperature: 3.4, label: "Bedeckt", icon: "cloud", isDay: true });
    expect(res.days).toHaveLength(2);
    expect(res.days[1]).toMatchObject({ label: "Leichter Regen", icon: "rain", precipitationProbability: null });
  });

  it("lehnt unerwartete Antworten ab", () => {
    expect(() => parseForecast({ error: true })).toThrow();
  });

  it("parst Geocoding-Ergebnisse", () => {
    const res = parseGeocode({
      results: [{ id: 1, name: "Freising", latitude: 48.4, longitude: 11.74, country: "Deutschland", admin1: "Bayern", postcodes: ["85354"] }],
    });
    expect(res[0]).toEqual({ id: 1, name: "Freising", detail: "85354, Bayern, Deutschland", latitude: 48.4, longitude: 11.74 });
    expect(parseGeocode({})).toEqual([]);
  });

  it("übersetzt WMO-Codes", () => {
    expect(describeWeatherCode(0).label).toBe("Klar");
    expect(describeWeatherCode(95).icon).toBe("storm");
    expect(describeWeatherCode(73).icon).toBe("snow");
  });
});
