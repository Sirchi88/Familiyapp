import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { FamilyContext } from "@/lib/family/context";
import { guessCategory, type ProductCategory } from "@/lib/product-categories";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export interface ProductRef {
  id: string | null;
  category: ProductCategory;
}

/**
 * Findet oder legt Produkte an (Name ist je Familie eindeutig, ohne Groß-/Kleinschreibung).
 * - `category` gesetzt: wird beim Produkt gemerkt (Lernen aus der Auswahl).
 * - sonst: gemerkte Kategorie oder Stichwort-Zuordnung.
 */
export async function resolveProducts(
  supabase: Client,
  ctx: FamilyContext,
  items: { name: string; category?: ProductCategory; unit?: string | null }[],
): Promise<Map<string, ProductRef>> {
  const out = new Map<string, ProductRef>();
  const keys = [...new Set(items.map((i) => i.name.trim().toLowerCase()))];
  if (keys.length === 0) return out;

  const { data: existing } = await supabase.from("products").select("id, name, category, use_count").eq("family_id", ctx.family.id).limit(5000);
  const byKey = new Map((existing ?? []).map((p) => [p.name.trim().toLowerCase(), p]));

  for (const item of items) {
    const key = item.name.trim().toLowerCase();
    if (out.has(key)) continue;
    const found = byKey.get(key);
    if (found) {
      const category = item.category ?? (found.category as ProductCategory);
      await supabase
        .from("products")
        .update({ category, use_count: found.use_count + 1, ...(item.unit ? { default_unit: item.unit } : {}) })
        .eq("id", found.id);
      out.set(key, { id: found.id, category });
    } else {
      const category = item.category ?? guessCategory(item.name);
      const { data } = await supabase
        .from("products")
        .insert({ family_id: ctx.family.id, name: item.name.trim(), category, default_unit: item.unit ?? null, use_count: 1 })
        .select("id")
        .single();
      out.set(key, { id: data?.id ?? null, category });
    }
  }
  return out;
}
