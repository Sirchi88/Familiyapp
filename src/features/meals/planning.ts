/**
 * Prozess A: Essensplan → Einkaufsliste, unter Berücksichtigung des Vorrats.
 * Reine Funktionen (ohne Datenbank), damit sie getestet werden können.
 */
import { mergeKey, scale } from "@/lib/quantities";

export interface PlannedIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface PlannedMeal {
  entryId: string;
  recipeId: string | null;
  recipeTitle: string;
  recipeServings: number;
  servings: number;
  cooked: boolean;
  ingredients: PlannedIngredient[];
}

export interface PantryStock {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface ShoppingNeed {
  key: string;
  name: string;
  /** Benötigte Gesamtmenge laut Plan */
  required: number | null;
  /** Davon im Vorrat */
  inStock: number | null;
  /** Noch zu kaufen (null = ohne Mengenangabe) */
  toBuy: number | null;
  unit: string | null;
  /** Vorrat deckt den Bedarf vollständig */
  covered: boolean;
  /** Grundzutat (Salz, Pfeffer, Wasser …) – standardmäßig nicht ausgewählt */
  basic: boolean;
  recipes: string[];
  recipeIds: string[];
}

const BASICS = /^(salz|pfeffer|wasser|leitungswasser|eiswasser|salz und pfeffer|salz & pfeffer|zucker|öl|olivenöl|rapsöl|pflanzenöl|sonnenblumenöl|essig)$/i;
export const isBasicIngredient = (name: string) => BASICS.test(name.trim());

const round = (n: number) => Math.round(n * 100) / 100;

/** Gesamtbedarf aller noch nicht gekochten Gerichte, abzüglich Vorrat. */
export function computeShoppingNeeds(meals: PlannedMeal[], pantry: PantryStock[]): ShoppingNeed[] {
  const needs = new Map<string, ShoppingNeed>();
  for (const meal of meals) {
    if (meal.cooked || !meal.recipeId) continue;
    const factor = meal.servings / Math.max(meal.recipeServings, 1);
    for (const ing of meal.ingredients) {
      const key = mergeKey(ing.name, ing.unit);
      const qty = scale(ing.quantity, factor);
      const n = needs.get(key);
      if (!n) {
        needs.set(key, {
          key,
          name: ing.name.trim(),
          required: qty,
          inStock: null,
          toBuy: qty,
          unit: ing.unit,
          covered: false,
          basic: isBasicIngredient(ing.name),
          recipes: [meal.recipeTitle],
          recipeIds: [meal.recipeId],
        });
      } else {
        n.required = n.required !== null && qty !== null ? round(n.required + qty) : n.required ?? qty;
        if (!n.recipes.includes(meal.recipeTitle)) n.recipes.push(meal.recipeTitle);
        if (!n.recipeIds.includes(meal.recipeId)) n.recipeIds.push(meal.recipeId);
      }
    }
  }

  const stock = new Map<string, number | null>();
  const present = new Set<string>();
  for (const p of pantry) {
    const key = mergeKey(p.name, p.unit);
    if (p.quantity === null || p.quantity > 0) present.add(p.name.trim().toLowerCase());
    if (p.quantity !== null) stock.set(key, round((stock.get(key) ?? 0) + p.quantity));
    else if (!stock.has(key)) stock.set(key, null);
  }

  for (const n of needs.values()) {
    const s = stock.get(n.key);
    if (n.required !== null && typeof s === "number") {
      n.inStock = s;
      n.toBuy = round(Math.max(n.required - s, 0));
      n.covered = n.toBuy === 0;
      if (n.covered) n.toBuy = null;
    } else {
      n.toBuy = n.required;
      // Ohne vergleichbare Menge: vorhanden, wenn gleichnamiger Vorrat existiert
      n.covered = present.has(n.name.toLowerCase()) && (n.required === null || s === null);
    }
  }

  return [...needs.values()].sort((a, b) => Number(a.covered) - Number(b.covered) || a.name.localeCompare(b.name, "de"));
}

/** Wie viele Zutaten eines Rezepts sind vorrätig? (Grundzutaten zählen nicht mit.) */
export function pantryCoverage(ingredients: PlannedIngredient[], pantry: PantryStock[]) {
  const relevant = ingredients.filter((i) => !isBasicIngredient(i.name));
  const available = new Set(pantry.filter((p) => p.quantity === null || p.quantity > 0).map((p) => p.name.trim().toLowerCase()));
  const have = relevant.filter((i) => available.has(i.name.trim().toLowerCase())).length;
  return { have, total: relevant.length };
}
