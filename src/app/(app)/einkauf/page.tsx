import type { Metadata } from "next";
import { loadPantry, loadProductSuggestions, loadShoppingItems, loadStores } from "@/features/shopping/data";
import { ShoppingPage } from "@/features/shopping/shopping-page";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Einkauf" };

export default async function EinkaufPage({ searchParams }: PageProps<"/einkauf">) {
  const ctx = await requireModuleAccess("shopping", "read");
  const sp = await searchParams;
  const tab = sp.tab === "vorrat" ? "vorrat" : "liste";
  const [items, stores, pantry, suggestions] = await Promise.all([loadShoppingItems(ctx), loadStores(ctx), loadPantry(ctx), loadProductSuggestions(ctx)]);
  return <ShoppingPage tab={tab} today={formatPlainDate(todayIn(ctx.family.timezone))} items={items} stores={stores} pantry={pantry} suggestions={suggestions} />;
}
