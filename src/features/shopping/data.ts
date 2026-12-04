import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import type { ProductCategory } from "@/lib/product-categories";
import type { PantryLocation } from "./schemas";

export interface ShoppingItemView {
  id: string;
  name: string;
  category: ProductCategory;
  quantity: number | null;
  unit: string | null;
  storeId: string | null;
  note: string | null;
  checked: boolean;
  addedBy: string | null;
  sourceRecipeId: string | null;
}

export interface StoreView {
  id: string;
  name: string;
  color: string;
}

export interface PantryItemView {
  id: string;
  name: string;
  category: ProductCategory;
  location: PantryLocation;
  quantity: number | null;
  unit: string | null;
  minQuantity: number | null;
  bestBefore: string | null;
  notes: string | null;
}

export interface ProductSuggestion {
  name: string;
  category: ProductCategory;
  unit: string | null;
}

export async function loadShoppingItems(ctx: FamilyContext): Promise<ShoppingItemView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_items")
    .select("id, name, category, quantity, unit, store_id, note, checked, added_by, source_recipe_id")
    .eq("family_id", ctx.family.id)
    .order("created_at")
    .limit(1000);
  if (error) throw error;
  return data.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category as ProductCategory,
    quantity: i.quantity,
    unit: i.unit,
    storeId: i.store_id,
    note: i.note,
    checked: i.checked,
    addedBy: i.added_by,
    sourceRecipeId: i.source_recipe_id,
  }));
}

export async function loadStores(ctx: FamilyContext): Promise<StoreView[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("stores").select("id, name, color").eq("family_id", ctx.family.id).order("sort").order("name");
  return data ?? [];
}

export async function loadPantry(ctx: FamilyContext): Promise<PantryItemView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pantry_items")
    .select("id, name, category, location, quantity, unit, min_quantity, best_before, notes")
    .eq("family_id", ctx.family.id)
    .order("name")
    .limit(2000);
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category as ProductCategory,
    location: p.location,
    quantity: p.quantity,
    unit: p.unit,
    minQuantity: p.min_quantity,
    bestBefore: p.best_before,
    notes: p.notes,
  }));
}

/** Häufig genutzte Produkte für die Autovervollständigung. */
export async function loadProductSuggestions(ctx: FamilyContext): Promise<ProductSuggestion[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("name, category, default_unit")
    .eq("family_id", ctx.family.id)
    .order("use_count", { ascending: false })
    .limit(400);
  return (data ?? []).map((p) => ({ name: p.name, category: p.category as ProductCategory, unit: p.default_unit }));
}
