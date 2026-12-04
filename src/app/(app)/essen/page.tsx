import type { Metadata } from "next";
import { loadMealPlan, loadRecipes } from "@/features/meals/data";
import { MealsPage } from "@/features/meals/meals-page";
import { loadPantry, loadStores } from "@/features/shopping/data";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, parsePlainDate, todayIn } from "@/lib/dates";
import { hasAccess } from "@/lib/modules";
import { addDays, weekdayIndex } from "@/lib/recurrence";

export const metadata: Metadata = { title: "Essen" };

export default async function EssenPage({ searchParams }: PageProps<"/essen">) {
  const ctx = await requireModuleAccess("meals", "read");
  const sp = await searchParams;
  const tab = sp.tab === "rezepte" ? "rezepte" : "plan";
  const today = todayIn(ctx.family.timezone);
  const anchor = typeof sp.woche === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.woche) ? parsePlainDate(sp.woche) : today;
  const weekStart = addDays(anchor, -weekdayIndex(anchor));
  const canReadShopping = hasAccess(ctx.permissions.shopping, "read");

  const [entries, recipes, pantry, stores] = await Promise.all([
    loadMealPlan(ctx, formatPlainDate(weekStart), formatPlainDate(addDays(weekStart, 6))),
    loadRecipes(ctx),
    canReadShopping ? loadPantry(ctx) : null,
    canReadShopping ? loadStores(ctx) : [],
  ]);

  return (
    <MealsPage
      tab={tab}
      weekStart={formatPlainDate(weekStart)}
      today={formatPlainDate(today)}
      entries={entries}
      recipes={recipes}
      pantry={pantry && pantry.map((p) => ({ name: p.name, quantity: p.quantity, unit: p.unit }))}
      stores={stores.map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}
