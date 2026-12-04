"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { normalizeQuantity } from "@/lib/quantities";
import { extractRecipe, type RecipeDraft } from "@/lib/recipe-import";
import { SafeFetchError, safeFetchText } from "@/lib/safe-fetch";
import { resolveProducts } from "@/features/shopping/products";
import { mealEntrySchema, recipeInputSchema, type MealEntryInput, type RecipeInput } from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };

function revalidateMeals(recipeId?: string) {
  revalidatePath("/essen");
  if (recipeId) revalidatePath(`/essen/rezept/${recipeId}`);
  revalidatePath("/");
}

async function requireMealsWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.meals, "write") ? ctx : null;
}

// ---------------------------------------------------------------------------
// Rezepte
// ---------------------------------------------------------------------------

export async function saveRecipe(input: RecipeInput): Promise<ActionState & { recipeId?: string }> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const parsed = recipeInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const supabase = await createClient();

  const values = {
    family_id: ctx.family.id,
    title: v.title,
    description: v.description || null,
    servings: v.servings,
    prep_minutes: v.prepMinutes,
    cook_minutes: v.cookMinutes,
    tags: [...new Set(v.tags)],
    steps: v.steps,
    source_url: v.sourceUrl,
    image_url: v.imageUrl,
    notes: v.notes || null,
  };

  let recipeId = v.id;
  if (recipeId) {
    const { error, count } = await supabase.from("recipes").update(values, { count: "exact" }).eq("id", recipeId).eq("family_id", ctx.family.id);
    if (error) return { error: friendlyError(error.message) };
    if (!count) return { error: "Rezept nicht gefunden." };
  } else {
    const { data, error } = await supabase.from("recipes").insert({ ...values, created_by: ctx.userId }).select("id").single();
    if (error) return { error: friendlyError(error.message) };
    recipeId = data.id;
  }

  // Zutaten ersetzen (normalisierte Mengen, mit Produkt verknüpft)
  const ingredients = v.ingredients.map((i) => ({ ...i, ...normalizeQuantity(i.quantity, i.unit) }));
  const products = await resolveProducts(supabase, ctx, ingredients);
  const del = await supabase.from("recipe_ingredients").delete().eq("recipe_id", recipeId);
  if (del.error) return { error: friendlyError(del.error.message) };
  if (ingredients.length) {
    const ins = await supabase.from("recipe_ingredients").insert(
      ingredients.map((i, sort) => ({
        recipe_id: recipeId!,
        family_id: ctx.family.id,
        sort,
        product_id: products.get(i.name.trim().toLowerCase())?.id ?? null,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        note: i.note,
      })),
    );
    if (ins.error) return { error: friendlyError(ins.error.message) };
  }

  revalidateMeals(recipeId);
  return { ok: true, recipeId, message: v.id ? "Rezept gespeichert" : "Rezept angelegt" };
}

export async function deleteRecipe(id: string): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("recipes").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals();
  return { ok: true, message: "Rezept gelöscht" };
}

export async function toggleFavorite(id: string, favorite: boolean): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("recipes").update({ favorite }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals(id);
  return { ok: true };
}

/**
 * Liest ein Rezept von einer Webseite. Es wird nichts gespeichert – das
 * Ergebnis landet zur Prüfung im Formular.
 */
export async function importRecipeFromUrl(url: string): Promise<ActionState & { draft?: RecipeDraft }> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  if (typeof url !== "string" || url.length > 2000) return { error: "Ungültiger Link." };
  try {
    const page = await safeFetchText(url, { accept: "text/html,application/xhtml+xml", maxBytes: 3_000_000 });
    const draft = extractRecipe(page.text, page.url);
    if (!draft) {
      return { error: "Auf dieser Seite wurden keine Rezeptdaten gefunden. Bitte das Rezept manuell eingeben." };
    }
    return { ok: true, draft, message: "Rezept gelesen – bitte prüfen und speichern" };
  } catch (e) {
    return { error: e instanceof SafeFetchError ? e.message : "Die Seite konnte nicht gelesen werden." };
  }
}

// ---------------------------------------------------------------------------
// Essensplan
// ---------------------------------------------------------------------------

export async function saveMealEntry(input: MealEntryInput): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const parsed = mealEntrySchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const supabase = await createClient();
  const values = {
    family_id: ctx.family.id,
    date: v.date,
    slot: v.slot,
    recipe_id: v.recipeId,
    title: v.recipeId ? null : v.title,
    servings: v.servings,
    notes: v.notes || null,
  };
  const { error } = v.id
    ? await supabase.from("meal_plan_entries").update(values).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("meal_plan_entries").insert({ ...values, created_by: ctx.userId });
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals();
  return { ok: true, message: v.id ? "Gespeichert" : "Im Essensplan eingetragen" };
}

export async function deleteMealEntry(id: string): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("meal_plan_entries").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals();
  return { ok: true, message: "Aus dem Plan entfernt" };
}

/** Gericht als gekocht markieren, optional Zutaten vom Vorrat abziehen. */
export async function cookMeal(id: string, deduct: boolean): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cook_meal", { p_entry_id: id, p_deduct: deduct });
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals();
  revalidatePath("/einkauf");
  const n = data ?? 0;
  return { ok: true, message: deduct && n > 0 ? `Guten Appetit! ${n} Vorräte aktualisiert` : "Als gekocht markiert" };
}

export async function uncookMeal(id: string): Promise<ActionState> {
  const ctx = await requireMealsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("meal_plan_entries").update({ cooked_at: null }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateMeals();
  return { ok: true, message: "Wieder offen (Vorrat bitte ggf. selbst korrigieren)" };
}
