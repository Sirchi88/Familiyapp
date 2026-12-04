import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import type { MealSlot } from "./schemas";

export interface IngredientView {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
}

export interface RecipeSummary {
  id: string;
  title: string;
  servings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  tags: string[];
  imageUrl: string | null;
  favorite: boolean;
  ingredients: IngredientView[];
}

export interface RecipeDetail extends RecipeSummary {
  description: string | null;
  steps: string[];
  sourceUrl: string | null;
  notes: string | null;
}

export interface MealEntryView {
  id: string;
  date: string;
  slot: MealSlot;
  recipeId: string | null;
  title: string;
  servings: number;
  notes: string | null;
  cooked: boolean;
  recipeServings: number;
  imageUrl: string | null;
  ingredients: IngredientView[];
}

const ING = "recipe_ingredients(id, name, quantity, unit, note, sort)";
type IngRow = { id: string; name: string; quantity: number | null; unit: string | null; note: string | null; sort: number };
const sortIngredients = (rows: IngRow[]): IngredientView[] =>
  [...rows].sort((a, b) => a.sort - b.sort).map(({ id, name, quantity, unit, note }) => ({ id, name, quantity, unit, note }));

export async function loadRecipes(ctx: FamilyContext): Promise<RecipeSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recipes")
    .select(`id, title, servings, prep_minutes, cook_minutes, tags, image_url, favorite, ${ING}`)
    .eq("family_id", ctx.family.id)
    .order("title")
    .limit(1000);
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    servings: r.servings,
    prepMinutes: r.prep_minutes,
    cookMinutes: r.cook_minutes,
    tags: r.tags,
    imageUrl: r.image_url,
    favorite: r.favorite,
    ingredients: sortIngredients(r.recipe_ingredients as IngRow[]),
  }));
}

export async function loadRecipe(ctx: FamilyContext, id: string): Promise<RecipeDetail | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("recipes")
    .select(`*, ${ING}`)
    .eq("family_id", ctx.family.id)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    servings: data.servings,
    prepMinutes: data.prep_minutes,
    cookMinutes: data.cook_minutes,
    tags: data.tags,
    steps: data.steps,
    imageUrl: data.image_url,
    sourceUrl: data.source_url,
    favorite: data.favorite,
    notes: data.notes,
    ingredients: sortIngredients(data.recipe_ingredients as IngRow[]),
  };
}

export async function loadMealPlan(ctx: FamilyContext, from: string, to: string): Promise<MealEntryView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plan_entries")
    .select(`id, date, slot, recipe_id, title, servings, notes, cooked_at, recipes(title, servings, image_url, ${ING})`)
    .eq("family_id", ctx.family.id)
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("created_at");
  if (error) throw error;
  const order = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 } as const;
  return data
    .map((e) => ({
      id: e.id,
      date: e.date,
      slot: e.slot,
      recipeId: e.recipe_id,
      title: e.recipes?.title ?? e.title ?? "Gericht",
      servings: e.servings,
      notes: e.notes,
      cooked: e.cooked_at !== null,
      recipeServings: e.recipes?.servings ?? e.servings,
      imageUrl: e.recipes?.image_url ?? null,
      ingredients: e.recipes ? sortIngredients(e.recipes.recipe_ingredients as IngRow[]) : [],
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || order[a.slot] - order[b.slot]);
}
