/**
 * Liest Rezeptdaten aus einer Webseite (schema.org/Recipe als JSON-LD).
 * Das nutzen die meisten Rezeptseiten (z. B. Chefkoch, Lecker, Kitchen Stories).
 * Es werden nur Daten übernommen, die auf der Seite stehen – nichts wird ergänzt.
 * Der Nutzer prüft das Ergebnis im Formular, bevor gespeichert wird.
 */

import { parseIngredient, type ParsedIngredient } from "./quantities";

export interface RecipeDraft {
  title: string;
  description: string;
  servings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  tags: string[];
  steps: string[];
  ingredients: ParsedIngredient[];
  sourceUrl: string;
  imageUrl: string | null;
}

type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", deg: "°", frac12: "½", frac14: "¼", frac34: "¾" };

export function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENTITIES[n] ?? m);
}

const clean = (v: Json): string =>
  typeof v === "string" ? decodeEntities(v.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "";

/** ISO-8601-Dauer „PT1H30M“ → 90 Minuten. */
export function parseDuration(v: Json): number | null {
  if (typeof v !== "string") return null;
  const m = v.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i);
  if (!m) return null;
  const minutes = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return minutes > 0 && minutes <= 2880 ? minutes : null;
}

function typeIncludes(o: Obj, type: string) {
  const t = o["@type"];
  return t === type || (Array.isArray(t) && t.includes(type));
}

/** Sucht rekursiv (Arrays, @graph, mainEntity) nach einem Recipe-Objekt. */
function findRecipe(node: Json, depth = 0): Obj | null {
  if (depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n, depth + 1);
      if (r) return r;
    }
    return null;
  }
  if (!isObj(node)) return null;
  if (typeIncludes(node, "Recipe")) return node;
  for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    if (key in node) {
      const r = findRecipe(node[key], depth + 1);
      if (r) return r;
    }
  }
  return null;
}

function instructions(v: Json): string[] {
  if (typeof v === "string") {
    return v
      .split(/\n+|(?<=\.)\s+(?=\d+\.\s)/)
      .map((s) => clean(s).replace(/^\d+[.)]\s*/, ""))
      .filter(Boolean);
  }
  if (Array.isArray(v)) return v.flatMap(instructions);
  if (isObj(v)) {
    if (typeIncludes(v, "HowToSection")) {
      const name = clean(v.name);
      const inner = instructions(v.itemListElement);
      return name ? [`${name}:`, ...inner] : inner;
    }
    return instructions(v.text ?? v.name ?? "");
  }
  return [];
}

function image(v: Json): string | null {
  const pick = Array.isArray(v) ? v[0] : v;
  const url = typeof pick === "string" ? pick : isObj(pick) ? pick.url : null;
  return typeof url === "string" && /^https:\/\//.test(url) && url.length <= 2000 ? url : null;
}

function servings(v: Json): number {
  const raw = Array.isArray(v) ? v.find((x) => /\d/.test(String(x))) : v;
  const n = Number(String(raw ?? "").match(/\d+/)?.[0]);
  return Number.isFinite(n) && n >= 1 && n <= 50 ? n : 4;
}

function tags(r: Obj): string[] {
  const out = new Set<string>();
  const addAll = (v: Json) => {
    const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
    for (const t of list) {
      const s = clean(t);
      if (s && s.length <= 30) out.add(s);
    }
  };
  addAll(r.recipeCategory);
  addAll(r.recipeCuisine);
  addAll(r.keywords);
  return [...out].slice(0, 10);
}

/** Extrahiert alle JSON-LD-Blöcke einer HTML-Seite. */
export function jsonLdBlocks(html: string): Json[] {
  const out: Json[] = [];
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    try {
      out.push(JSON.parse(m[1].trim()));
    } catch {
      // Manche Seiten liefern fehlerhaftes JSON – diese Blöcke werden übersprungen
    }
  }
  return out;
}

export function extractRecipe(html: string, sourceUrl: string): RecipeDraft | null {
  const recipe = findRecipe(jsonLdBlocks(html));
  if (!recipe) return null;
  const title = clean(recipe.name).slice(0, 140);
  if (!title) return null;

  const ingredientLines = (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : Array.isArray(recipe.ingredients) ? recipe.ingredients : [])
    .map(clean)
    .filter(Boolean)
    .slice(0, 80);

  const total = parseDuration(recipe.totalTime);
  const prep = parseDuration(recipe.prepTime);
  const cook = parseDuration(recipe.cookTime) ?? (total && prep && total > prep ? total - prep : null);

  return {
    title,
    description: clean(recipe.description).slice(0, 2000),
    servings: servings(recipe.recipeYield),
    prepMinutes: prep ?? (cook ? null : total),
    cookMinutes: cook,
    tags: tags(recipe),
    steps: instructions(recipe.recipeInstructions).map((s) => s.slice(0, 2000)).slice(0, 100),
    ingredients: ingredientLines.map(parseIngredient),
    sourceUrl,
    imageUrl: image(recipe.image),
  };
}
