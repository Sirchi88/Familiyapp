import { describe, expect, it } from "vitest";
import { isPlaceCategory, mapsRouteUrl, mapsSearchUrl } from "@/features/outings/places";
import { rankPlacesForWeather, weatherFit, weatherHint } from "@/features/outings/weather-advice";
import { outingSchema, placeSchema, templateSchema } from "@/features/outings/schemas";

const day = (icon: "sun" | "rain" | "storm" | "partly" | "snow", max: number, p: number | null) => ({ icon, max, precipitationProbability: p });

describe("Google-Maps-Links", () => {
  it("kodiert Name und Adresse", () => {
    expect(mapsSearchUrl("Wildpark", "Am Weiher 1, Bad Wörishofen")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Wildpark%2C%20Am%20Weiher%201%2C%20Bad%20W%C3%B6rishofen",
    );
    expect(mapsRouteUrl("Badesee & Kiosk", null)).toBe("https://www.google.com/maps/dir/?api=1&destination=Badesee%20%26%20Kiosk");
  });
  it("kennt nur gültige Kategorien", () => {
    expect(isPlaceCategory("playground")).toBe(true);
    expect(isPlaceCategory("casino")).toBe(false);
  });
});

describe("Wetter für Ausflüge", () => {
  it("bewertet nachvollziehbar", () => {
    expect(weatherFit(day("sun", 24, 5))).toBe("good");
    expect(weatherFit(day("partly", 18, 45))).toBe("mixed");
    expect(weatherFit(day("rain", 15, 80))).toBe("bad");
    expect(weatherFit(day("storm", 25, 20))).toBe("bad");
    expect(weatherFit(day("sun", 35, 0))).toBe("mixed");
    expect(weatherFit(day("snow", -1, 30))).toBe("mixed");
    expect(weatherFit(day("sun", 20, null))).toBe("good");
  });

  it("gibt passende Hinweise", () => {
    expect(weatherHint(day("rain", 15, 80), "outdoor")).toBe("Wetter ungünstig – vielleicht ein Ziel drinnen?");
    expect(weatherHint(day("rain", 15, 80), "indoor")).toBeNull();
    expect(weatherHint(day("sun", 35, 0), "outdoor")).toContain("heiß");
    expect(weatherHint(day("partly", 18, 45), null)).toContain("Regenjacken");
    expect(weatherHint(day("sun", 22, 0), "outdoor")).toBeNull();
  });

  it("sortiert Orte nach Wetter", () => {
    const places = [
      { name: "Badesee", setting: "outdoor" as const, favorite: false },
      { name: "Hallenbad", setting: "indoor" as const, favorite: false },
      { name: "Bauernhof", setting: "mixed" as const, favorite: false },
      { name: "Spielplatz", setting: "outdoor" as const, favorite: true },
    ];
    expect(rankPlacesForWeather(places, "good").map((p) => p.name)).toEqual(["Spielplatz", "Badesee", "Bauernhof", "Hallenbad"]);
    expect(rankPlacesForWeather(places, "bad").map((p) => p.name)).toEqual(["Hallenbad", "Bauernhof"]);
  });
});

describe("Eingaben", () => {
  it("geplanter Ausflug braucht ein Datum, Idee nicht", () => {
    const base = { title: "Radtour", status: "planned" as const };
    expect(outingSchema.safeParse(base).success).toBe(false);
    expect(outingSchema.safeParse({ ...base, date: "2026-12-12" }).success).toBe(true);
    expect(outingSchema.safeParse({ ...base, status: "idea" }).success).toBe(true);
  });
  it("Titel oder Ort ist Pflicht, Uhrzeiten werden geprüft", () => {
    expect(outingSchema.safeParse({ status: "idea" }).success).toBe(false);
    const r = outingSchema.safeParse({ title: "X", status: "planned", date: "2026-12-12", startTime: "14:00", endTime: "10:00" });
    expect(r.success).toBe(false);
    expect(outingSchema.safeParse({ title: "X", status: "planned", date: "2026-12-12", startTime: "25:00" }).success).toBe(false);
  });
  it("Ort: Webseite nur als http(s)-Adresse", () => {
    const base = { name: "Zoo", category: "animals" as const, setting: "outdoor" as const };
    expect(placeSchema.safeParse({ ...base, website: "javascript:alert(1)" }).success).toBe(false);
    expect(placeSchema.safeParse({ ...base, website: "https://zoo.example" }).success).toBe(true);
    expect(placeSchema.parse({ ...base, distanceKm: 12.345, website: "" })).toMatchObject({ distanceKm: 12.3, website: null });
  });
  it("Vorlage begrenzt Einträge", () => {
    expect(templateSchema.safeParse({ name: "Test", items: Array.from({ length: 101 }, (_, i) => `x${i}`) }).success).toBe(false);
  });
});
