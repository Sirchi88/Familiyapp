export type WeatherIcon =
  | "sun"
  | "partly"
  | "cloud"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "storm";

/** WMO-Wettercodes (Open-Meteo) → deutsche Beschreibung + Symbol. */
export function describeWeatherCode(code: number): { label: string; icon: WeatherIcon } {
  if (code === 0) return { label: "Klar", icon: "sun" };
  if (code === 1) return { label: "Überwiegend klar", icon: "partly" };
  if (code === 2) return { label: "Teilweise bewölkt", icon: "partly" };
  if (code === 3) return { label: "Bedeckt", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Nebel", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Nieselregen", icon: "drizzle" };
  if (code === 61 || code === 80) return { label: "Leichter Regen", icon: "rain" };
  if (code === 63 || code === 81) return { label: "Regen", icon: "rain" };
  if (code === 65 || code === 82) return { label: "Starker Regen", icon: "rain" };
  if (code === 66 || code === 67) return { label: "Gefrierender Regen", icon: "rain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Schnee", icon: "snow" };
  if (code >= 95) return { label: "Gewitter", icon: "storm" };
  return { label: "Unbekannt", icon: "cloud" };
}
