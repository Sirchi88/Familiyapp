import type { WeatherDay } from "@/lib/weather/open-meteo";
import type { PlaceSetting } from "./places";

export type WeatherFit = "good" | "mixed" | "bad";

/**
 * Bewertet einen Vorhersagetag für Unternehmungen im Freien.
 * Bewusst einfache, nachvollziehbare Regeln statt erfundener „Wetter-Scores“.
 */
export function weatherFit(day: Pick<WeatherDay, "icon" | "max" | "precipitationProbability">): WeatherFit {
  const p = day.precipitationProbability ?? 0;
  if (day.icon === "storm" || p >= 70 || (day.icon === "rain" && p >= 50) || day.max <= -5) return "bad";
  if (p >= 40 || day.icon === "rain" || day.icon === "snow" || day.icon === "drizzle" || day.max >= 33 || day.max <= 3) return "mixed";
  return "good";
}

export function weatherHint(day: Pick<WeatherDay, "icon" | "max" | "precipitationProbability">, setting: PlaceSetting | null): string | null {
  const fit = weatherFit(day);
  if (setting === "indoor") return null;
  if (fit === "bad") return setting === "outdoor" ? "Wetter ungünstig – vielleicht ein Ziel drinnen?" : "Wetter ungünstig – Regensachen einpacken";
  if (fit === "mixed") {
    if (day.max >= 33) return "Sehr heiß – Schatten, Wasser und Sonnenschutz einplanen";
    if (day.max <= 3) return "Kalt – warme Kleidung einpacken";
    return "Wechselhaft – Regenjacken einpacken";
  }
  return null;
}

/** Passende Orte für einen Tag: bei schlechtem Wetter zuerst drinnen, bei gutem zuerst draußen. */
export function rankPlacesForWeather<T extends { setting: PlaceSetting; favorite: boolean; name: string }>(places: T[], fit: WeatherFit): T[] {
  const score = (p: T) => {
    const s = fit === "bad" ? { indoor: 0, mixed: 1, outdoor: 3 }[p.setting] : fit === "good" ? { outdoor: 0, mixed: 1, indoor: 2 }[p.setting] : { mixed: 0, indoor: 1, outdoor: 1 }[p.setting];
    return s * 2 - (p.favorite ? 1 : 0);
  };
  return [...places].filter((p) => !(fit === "bad" && p.setting === "outdoor")).sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name, "de"));
}
