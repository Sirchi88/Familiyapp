/** Ausflugsorte: Kategorien, Labels und Links zu Google Maps (ohne API, ohne Schlüssel). */

export const PLACE_CATEGORIES = [
  "playground",
  "nature",
  "hiking",
  "swimming",
  "animals",
  "museum",
  "leisure_park",
  "sports",
  "food",
  "culture",
  "shopping",
  "other",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export const PLACE_CATEGORY_LABELS: Record<PlaceCategory, string> = {
  playground: "Spielplatz",
  nature: "Natur & See",
  hiking: "Wandern & Radeln",
  swimming: "Baden",
  animals: "Tiere & Bauernhof",
  museum: "Museum",
  leisure_park: "Freizeitpark",
  sports: "Sport & Toben",
  food: "Einkehr & Café",
  culture: "Stadt & Kultur",
  shopping: "Bummeln",
  other: "Sonstiges",
};

export const PLACE_CATEGORY_EMOJI: Record<PlaceCategory, string> = {
  playground: "🛝",
  nature: "🌳",
  hiking: "🥾",
  swimming: "🏊",
  animals: "🐐",
  museum: "🏛️",
  leisure_park: "🎢",
  sports: "⚽",
  food: "🍰",
  culture: "🏰",
  shopping: "🛍️",
  other: "📍",
};

export const PLACE_SETTINGS = ["indoor", "outdoor", "mixed"] as const;
export type PlaceSetting = (typeof PLACE_SETTINGS)[number];
export const SETTING_LABELS: Record<PlaceSetting, string> = { indoor: "Drinnen", outdoor: "Draußen", mixed: "Drinnen & draußen" };

export const isPlaceCategory = (v: string): v is PlaceCategory => (PLACE_CATEGORIES as readonly string[]).includes(v);

const query = (name: string, address: string | null) => [name, address].filter(Boolean).join(", ");

/** Öffnet die Suche in Google Maps (externer Link, keine Datenübertragung durch die App). */
export const mapsSearchUrl = (name: string, address: string | null) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query(name, address))}`;

/** Startet die Routenplanung in Google Maps vom aktuellen Standort des Geräts. */
export const mapsRouteUrl = (name: string, address: string | null) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query(name, address))}`;
