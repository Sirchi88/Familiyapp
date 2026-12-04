/**
 * Mengen & Einheiten für Rezepte, Einkaufsliste und Vorrat.
 *
 * Gespeichert wird immer in normalisierten Einheiten (kg → g, l → ml), damit
 * gleiche Zutaten aus verschiedenen Quellen zusammengerechnet werden können.
 * Angezeigt wird wieder „menschlich“ (1500 g → 1,5 kg).
 */

export interface Quantity {
  quantity: number | null;
  unit: string | null;
}

export interface ParsedIngredient extends Quantity {
  name: string;
  note: string | null;
}

/** Kanonische Einheiten mit Schreibvarianten (klein geschrieben, ohne Punkt). */
const UNIT_ALIASES: Record<string, { unit: string; factor: number }> = {};
const add = (unit: string, factor: number, ...aliases: string[]) => {
  for (const a of factor === 1 ? [unit.toLowerCase(), ...aliases] : aliases) UNIT_ALIASES[a] = { unit, factor };
};
add("g", 1, "gr", "gramm");
add("g", 1000, "kg", "kilo", "kilogramm");
add("ml", 1, "milliliter");
add("ml", 10, "cl");
add("ml", 1000, "l", "liter");
add("EL", 1, "el", "essl", "esslöffel", "eßlöffel", "tbsp");
add("TL", 1, "tl", "teel", "teelöffel", "tsp");
add("Prise", 1, "prise", "prisen", "msp", "messerspitze");
add("Stk", 1, "stk", "stück", "st", "stck");
add("Pck", 1, "pck", "päckchen", "packung", "pkg", "pack", "pkt");
add("Dose", 1, "dose", "dosen");
add("Glas", 1, "glas", "gläser");
add("Bund", 1, "bund", "bd");
add("Zehe", 1, "zehe", "zehen");
add("Becher", 1, "becher");
add("Tasse", 1, "tasse", "tassen");
add("Scheibe", 1, "scheibe", "scheiben");
add("Flasche", 1, "flasche", "flaschen", "fl");
add("Beutel", 1, "beutel");
add("Kopf", 1, "kopf", "köpfe");
add("Handvoll", 1, "handvoll");
add("Würfel", 1, "würfel");
add("Tüte", 1, "tüte", "tüten");
add("Netz", 1, "netz");
add("Rolle", 1, "rolle", "rollen");
add("Kiste", 1, "kiste", "kisten");

export const UNIT_OPTIONS = ["g", "kg", "ml", "l", "Stk", "EL", "TL", "Prise", "Pck", "Dose", "Glas", "Bund", "Zehe", "Becher", "Flasche", "Beutel", "Scheibe"];

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** Normalisiert Menge + Einheit (kg → g usw.). Unbekannte Einheiten bleiben unverändert. */
export function normalizeQuantity(quantity: number | null, unit: string | null | undefined): Quantity {
  const key = unit?.trim().replace(/\.$/, "").toLowerCase();
  if (!key) return { quantity, unit: null };
  const alias = UNIT_ALIASES[key];
  if (!alias) return { quantity, unit: unit!.trim().slice(0, 12) };
  return { quantity: quantity === null ? null : round(quantity * alias.factor), unit: alias.unit };
}

export function isKnownUnit(word: string) {
  return word.replace(/\.$/, "").toLowerCase() in UNIT_ALIASES;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Liest eine Zahl wie „1,5“, „1 1/2“, „½“, „1½“, „2-3“ (→ 3, obere Grenze). */
function parseNumber(token: string): number | null {
  const t = token.trim();
  if (!t) return null;
  const range = t.match(/^(\S+?)\s*[-–]\s*(\S+)$/);
  if (range) return parseNumber(range[2]);
  const mixed = t.match(/^(\d+)\s*([½¼¾⅓⅔⅛])$/);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]];
  if (t in FRACTIONS) return FRACTIONS[t];
  const mixedSlash = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixedSlash) return Number(mixedSlash[1]) + Number(mixedSlash[2]) / Number(mixedSlash[3]);
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const NUMBER_RE = /^((?:\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛])?|[½¼¾⅓⅔⅛])(?:\s+\d+\/\d+|\/\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*/;

/**
 * Zerlegt eine Zutatenzeile: „200 g Mehl (Type 405)“ → 200 g, „Mehl“, Notiz „Type 405“.
 * „Salz und Pfeffer“ → ohne Menge. Mengen werden normalisiert.
 */
export function parseIngredient(line: string): ParsedIngredient {
  let rest = line.replace(/\s+/g, " ").replace(/^[-•*·]\s*/, "").trim();
  let quantity: number | null = null;
  let unit: string | null = null;

  const num = rest.match(NUMBER_RE);
  if (num) {
    quantity = parseNumber(num[1].replace(/\s+(?=\d+\/)/, " "));
    rest = rest.slice(num[0].length);
  }

  // Einheit direkt an der Zahl („200g“) oder als nächstes Wort
  const unitMatch = rest.match(/^([A-Za-zÄÖÜäöüß]+\.?)(?=\s|$|\()/);
  if (unitMatch && isKnownUnit(unitMatch[1]) && (quantity !== null || /^(prise|etwas|msp)/i.test(unitMatch[1]))) {
    unit = unitMatch[1];
    rest = rest.slice(unitMatch[0].length).trim();
  }

  // Klammerzusatz und Text nach Komma als Notiz
  let note: string | null = null;
  const paren = rest.match(/\(([^)]*)\)/);
  if (paren) {
    note = paren[1].trim() || null;
    rest = rest.replace(paren[0], " ").replace(/\s+/g, " ").trim();
  }
  const comma = rest.indexOf(",");
  if (comma > 0) {
    const extra = rest.slice(comma + 1).trim();
    note = [note, extra].filter(Boolean).join(", ") || null;
    rest = rest.slice(0, comma).trim();
  }

  const name = rest.replace(/^(etwas|evtl\.?|ca\.?)\s+/i, "").trim() || line.trim();
  const normalized = normalizeQuantity(quantity, unit);
  return { name: name.slice(0, 80), note: note?.slice(0, 120) ?? null, ...normalized };
}

/** Skaliert eine Menge (z. B. Portionen 4 → 6). */
export function scale(quantity: number | null, factor: number) {
  return quantity === null ? null : round(quantity * factor);
}

const nf = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

/** „1500 g“ → „1,5 kg“, „0.5 Stk“ → „½ Stk“. */
export function formatQuantity(quantity: number | null, unit: string | null): string {
  if (quantity === null) return unit ?? "";
  let q = quantity;
  let u = unit;
  if (u === "g" && q >= 1000) {
    q = q / 1000;
    u = "kg";
  } else if (u === "ml" && q >= 1000) {
    q = q / 1000;
    u = "l";
  }
  const whole = Math.floor(q);
  const fracPart = round(q - whole);
  const symbol = Object.entries(FRACTIONS).find(([, v]) => Math.abs(v - fracPart) < 0.01)?.[0];
  const num = symbol && !["g", "kg", "ml", "l"].includes(u ?? "") ? `${whole > 0 ? whole : ""}${symbol}` : nf.format(q);
  return u ? `${num} ${u}` : num;
}

/** Schlüssel zum Zusammenführen gleicher Artikel. */
export const mergeKey = (name: string, unit: string | null) => `${name.trim().toLowerCase()}|${unit ?? ""}`;

/**
 * Führt Zutaten zusammen (gleicher Name + gleiche Einheit werden addiert).
 * Einträge ohne Menge bleiben ohne Menge.
 */
export function mergeQuantities<T extends { name: string; quantity: number | null; unit: string | null }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    const key = mergeKey(item.name, item.unit);
    const existing = map.get(key);
    if (!existing) map.set(key, { ...item });
    else if (existing.quantity !== null && item.quantity !== null) existing.quantity = round(existing.quantity + item.quantity);
    else if (existing.quantity === null) existing.quantity = item.quantity;
  }
  return [...map.values()];
}
