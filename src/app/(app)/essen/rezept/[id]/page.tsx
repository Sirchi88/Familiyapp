import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadRecipe } from "@/features/meals/data";
import { RecipeDetail } from "@/features/meals/recipe-detail";
import { loadPantry, loadStores } from "@/features/shopping/data";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { hasAccess } from "@/lib/modules";

export async function generateMetadata({ params }: PageProps<"/essen/rezept/[id]">): Promise<Metadata> {
  const ctx = await requireModuleAccess("meals", "read");
  const recipe = await loadRecipe(ctx, (await params).id);
  return { title: recipe?.title ?? "Rezept" };
}

export default async function RezeptPage({ params }: PageProps<"/essen/rezept/[id]">) {
  const ctx = await requireModuleAccess("meals", "read");
  const { id } = await params;
  const canReadShopping = hasAccess(ctx.permissions.shopping, "read");
  const [recipe, pantry, stores] = await Promise.all([loadRecipe(ctx, id), canReadShopping ? loadPantry(ctx) : null, canReadShopping ? loadStores(ctx) : []]);
  if (!recipe) notFound();
  return (
    <RecipeDetail
      recipe={recipe}
      pantry={pantry && pantry.map((p) => ({ name: p.name, quantity: p.quantity, unit: p.unit }))}
      stores={stores.map((s) => ({ id: s.id, name: s.name }))}
      today={formatPlainDate(todayIn(ctx.family.timezone))}
    />
  );
}
