"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { isProductCategory } from "@/lib/product-categories";
import { mergeKey, normalizeQuantity, parseIngredient } from "@/lib/quantities";
import { resolveProducts } from "./products";
import {
  bulkItemsSchema,
  itemInputSchema,
  pantryInputSchema,
  storeInputSchema,
  type BulkItemsInput,
  type ItemInput,
  type PantryInput,
  type StoreInput,
} from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };

function revalidateShopping() {
  revalidatePath("/einkauf");
  revalidatePath("/essen");
  revalidatePath("/");
}

async function requireShoppingWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.shopping, "write") ? ctx : null;
}

async function storeBelongs(ctx: FamilyContext, storeId: string | null) {
  if (!storeId) return true;
  const supabase = await createClient();
  const { data } = await supabase.from("stores").select("id").eq("id", storeId).eq("family_id", ctx.family.id).maybeSingle();
  return Boolean(data);
}

// ---------------------------------------------------------------------------
// Einkaufsliste
// ---------------------------------------------------------------------------

/**
 * Fügt Artikel hinzu. Gleicher Artikel (Name + Einheit) auf der offenen Liste
 * wird nicht doppelt angelegt, sondern die Menge erhöht.
 */
async function insertItems(ctx: FamilyContext, items: ReturnType<typeof bulkItemsSchema.parse>) {
  const supabase = await createClient();
  const normalized = items.map((i) => ({ ...i, ...normalizeQuantity(i.quantity, i.unit) }));
  const products = await resolveProducts(supabase, ctx, normalized);

  const { data: open } = await supabase
    .from("shopping_items")
    .select("id, name, unit, quantity, store_id")
    .eq("family_id", ctx.family.id)
    .eq("checked", false);
  const openByKey = new Map((open ?? []).map((o) => [mergeKey(o.name, o.unit), o]));

  let added = 0;
  let merged = 0;
  const inserts = [];
  for (const item of normalized) {
    const key = mergeKey(item.name, item.unit);
    const existing = openByKey.get(key);
    if (existing && (existing.store_id ?? null) === (item.storeId ?? existing.store_id ?? null)) {
      const quantity = existing.quantity !== null && item.quantity !== null ? existing.quantity + item.quantity : existing.quantity ?? item.quantity;
      const { error } = await supabase.from("shopping_items").update({ quantity }).eq("id", existing.id);
      if (error) return { error: friendlyError(error.message) };
      existing.quantity = quantity;
      merged++;
      continue;
    }
    const product = products.get(item.name.trim().toLowerCase());
    const row = {
      family_id: ctx.family.id,
      product_id: product?.id ?? null,
      name: item.name.trim(),
      category: item.category ?? product?.category ?? "other",
      quantity: item.quantity,
      unit: item.unit,
      store_id: item.storeId ?? null,
      note: item.note || null,
      added_by: ctx.member.id,
      source_meal_id: item.sourceMealId ?? null,
      source_recipe_id: item.sourceRecipeId ?? null,
    };
    inserts.push(row);
    openByKey.set(key, { id: "", name: row.name, unit: row.unit, quantity: row.quantity, store_id: row.store_id });
    added++;
  }
  if (inserts.length) {
    const { error } = await supabase.from("shopping_items").insert(inserts);
    if (error) return { error: friendlyError(error.message) };
  }
  return { added, merged };
}

/** Schnelleingabe: „2 kg Kartoffeln“, „Milch“, „3 Dosen Tomaten“. */
export async function quickAddItem(text: string, storeId: string | null): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const line = text.trim();
  if (!line) return { error: "Bitte einen Artikel eingeben." };
  if (line.length > 120) return { error: "Eingabe ist zu lang." };
  if (!(await storeBelongs(ctx, storeId))) return { error: "Unbekannter Markt." };

  const p = parseIngredient(line);
  const parsed = bulkItemsSchema.safeParse([{ name: p.name, quantity: p.quantity, unit: p.unit, note: p.note ?? "", storeId }]);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe." };
  const res = await insertItems(ctx, parsed.data);
  if ("error" in res) return { error: res.error };
  revalidateShopping();
  return { ok: true, message: res.merged ? `${p.name}: Menge erhöht` : `${p.name} hinzugefügt` };
}

export async function addItemsToList(input: BulkItemsInput): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const parsed = bulkItemsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe." };
  for (const storeId of new Set(parsed.data.map((i) => i.storeId))) {
    if (!(await storeBelongs(ctx, storeId))) return { error: "Unbekannter Markt." };
  }
  const res = await insertItems(ctx, parsed.data);
  if ("error" in res) return { error: res.error };
  revalidateShopping();
  const total = res.added + res.merged;
  return { ok: true, message: `${total} ${total === 1 ? "Artikel" : "Artikel"} auf der Einkaufsliste` };
}

export async function saveItem(input: ItemInput): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const parsed = itemInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  if (!(await storeBelongs(ctx, v.storeId))) return { error: "Unbekannter Markt." };

  if (!v.id) {
    const res = await insertItems(ctx, [{ ...v, sourceMealId: null, sourceRecipeId: null }]);
    if ("error" in res) return { error: res.error };
    revalidateShopping();
    return { ok: true, message: "Artikel hinzugefügt" };
  }

  const supabase = await createClient();
  const q = normalizeQuantity(v.quantity, v.unit);
  const products = await resolveProducts(supabase, ctx, [{ name: v.name, category: v.category, unit: q.unit }]);
  const { error, count } = await supabase
    .from("shopping_items")
    .update(
      {
        name: v.name,
        category: v.category,
        quantity: q.quantity,
        unit: q.unit,
        store_id: v.storeId,
        note: v.note || null,
        product_id: products.get(v.name.toLowerCase())?.id ?? null,
      },
      { count: "exact" },
    )
    .eq("id", v.id)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Artikel nicht gefunden." };
  revalidateShopping();
  return { ok: true, message: "Artikel gespeichert" };
}

export async function toggleItem(id: string, checked: boolean): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("shopping_items")
    .update(
      { checked, checked_at: checked ? new Date().toISOString() : null, checked_by: checked ? ctx.member.id : null },
      { count: "exact" },
    )
    .eq("id", id)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Artikel nicht gefunden – evtl. schon gelöscht." };
  revalidateShopping();
  return { ok: true };
}

export async function deleteItem(id: string): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_items").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  return { ok: true, message: "Artikel entfernt" };
}

/** Abgehakte Artikel entfernen und optional in den Vorrat übernehmen (Prozess A). */
export async function finishShopping(toPantry: boolean): Promise<ActionState & { count?: number }> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_shopping", { p_family_id: ctx.family.id, p_to_pantry: toPantry });
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  const n = data ?? 0;
  return { ok: true, count: n, message: toPantry ? `${n} Artikel in den Vorrat übernommen` : `${n} Artikel entfernt` };
}

// ---------------------------------------------------------------------------
// Märkte
// ---------------------------------------------------------------------------

export async function saveStore(input: StoreInput): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const parsed = storeInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("stores").update({ name: v.name, color: v.color }).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("stores").insert({ family_id: ctx.family.id, name: v.name, color: v.color, sort: Date.now() % 100000 });
  if (error) return { error: error.code === "23505" ? "Diesen Markt gibt es schon." : friendlyError(error.message) };
  revalidateShopping();
  return { ok: true, message: v.id ? "Markt gespeichert" : `${v.name} hinzugefügt` };
}

export async function deleteStore(id: string): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("stores").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  return { ok: true, message: "Markt entfernt – Artikel gelten jetzt für alle Märkte" };
}

// ---------------------------------------------------------------------------
// Vorrat
// ---------------------------------------------------------------------------

export async function savePantryItem(input: PantryInput): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const parsed = pantryInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const supabase = await createClient();
  const q = normalizeQuantity(v.quantity, v.unit);
  const factor = q.quantity !== null && v.quantity ? q.quantity / v.quantity : 1;
  const products = await resolveProducts(supabase, ctx, [{ name: v.name, category: v.category, unit: q.unit }]);
  const values = {
    family_id: ctx.family.id,
    product_id: products.get(v.name.toLowerCase())?.id ?? null,
    name: v.name,
    category: v.category,
    location: v.location,
    quantity: q.quantity,
    unit: q.unit,
    min_quantity: v.minQuantity === null ? null : Math.round(v.minQuantity * factor * 100) / 100,
    best_before: v.bestBefore,
    notes: v.notes || null,
  };
  const { error } = v.id
    ? await supabase.from("pantry_items").update(values).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("pantry_items").insert(values);
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  return { ok: true, message: v.id ? "Vorrat gespeichert" : `${v.name} im Vorrat` };
}

/** Menge im Vorrat um `delta` ändern (nicht unter 0). */
export async function adjustPantry(id: string, delta: number): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  if (!Number.isFinite(delta) || Math.abs(delta) > 100000) return { error: "Ungültige Menge." };
  const supabase = await createClient();
  const { data: item } = await supabase.from("pantry_items").select("quantity").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!item) return { error: "Eintrag nicht gefunden." };
  const quantity = Math.max(0, Math.round(((item.quantity ?? 0) + delta) * 100) / 100);
  const { error } = await supabase.from("pantry_items").update({ quantity }).eq("id", id);
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  return { ok: true };
}

export async function deletePantryItem(id: string): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("pantry_items").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateShopping();
  return { ok: true, message: "Aus dem Vorrat entfernt" };
}

/** Knappe Vorräte (Menge ≤ Mindestmenge) auf die Einkaufsliste setzen. */
export async function restockLowPantry(ids: string[]): Promise<ActionState> {
  const ctx = await requireShoppingWrite();
  if (!ctx) return DENIED;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200) return { error: "Keine Artikel ausgewählt." };
  const supabase = await createClient();
  const { data } = await supabase
    .from("pantry_items")
    .select("name, category, quantity, unit, min_quantity")
    .eq("family_id", ctx.family.id)
    .in("id", ids);
  if (!data?.length) return { error: "Keine Artikel gefunden." };
  const items = data.map((p) => ({
    name: p.name,
    category: isProductCategory(p.category) ? p.category : undefined,
    // Bis zur Mindestmenge auffüllen; ist sie erreicht, eine Mindestmenge nachkaufen
    quantity: p.min_quantity ? (p.min_quantity - (p.quantity ?? 0) > 0 ? p.min_quantity - (p.quantity ?? 0) : p.min_quantity) : null,
    unit: p.min_quantity ? p.unit : null,
    note: "",
    storeId: null,
    sourceMealId: null,
    sourceRecipeId: null,
  }));
  const res = await insertItems(ctx, items);
  if ("error" in res) return { error: res.error };
  revalidateShopping();
  return { ok: true, message: `${items.length} Artikel auf die Einkaufsliste gesetzt` };
}
