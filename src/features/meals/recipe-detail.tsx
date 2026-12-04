"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarPlus, Check, ChefHat, Clock, ExternalLink, Minus, Pencil, Plus, ShoppingCart, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { formatQuantity, scale } from "@/lib/quantities";
import { cn } from "@/lib/utils";
import { toggleFavorite } from "./actions";
import type { RecipeDetail as Recipe } from "./data";
import { MealEntryForm } from "./meal-entry-form";
import type { PantryStock } from "./planning";
import { RecipeForm, type RecipeFormValues } from "./recipe-form";
import { ShoppingPreview } from "./shopping-preview";

type SheetState = "edit" | "plan" | "shopping" | null;

export function RecipeDetail({ recipe, pantry, stores, today }: { recipe: Recipe; pantry: PantryStock[] | null; stores: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const { permissions } = useFamily();
  const canWrite = hasAccess(permissions.meals, "write");
  const canShop = hasAccess(permissions.shopping, "write") && pantry !== null;
  const [servings, setServings] = useState(recipe.servings);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [favorite, setFavorite] = useState(recipe.favorite);
  const [, start] = useTransition();
  const factor = servings / recipe.servings;
  const inPantry = new Set((pantry ?? []).filter((p) => p.quantity === null || p.quantity > 0).map((p) => p.name.trim().toLowerCase()));
  const time = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);
  const done = () => {
    setSheet(null);
    router.refresh();
  };

  const formValues: RecipeFormValues = {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description ?? "",
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes ? String(recipe.prepMinutes) : "",
    cookMinutes: recipe.cookMinutes ? String(recipe.cookMinutes) : "",
    tags: recipe.tags.join(", "),
    steps: recipe.steps.join("\n\n"),
    ingredients: recipe.ingredients.map((i) => ({ key: i.id, name: i.name, quantity: i.quantity === null ? "" : String(i.quantity).replace(".", ","), unit: i.unit ?? "", note: i.note ?? "" })),
    sourceUrl: recipe.sourceUrl ?? "",
    imageUrl: recipe.imageUrl ?? "",
    notes: recipe.notes ?? "",
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/essen?tab=rezepte" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Rezepte
      </Link>

      <Card className="mb-4 overflow-hidden p-0">
        {recipe.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- externes Rezeptbild
          <img src={recipe.imageUrl} alt="" referrerPolicy="no-referrer" className="h-48 w-full object-cover sm:h-64" />
        )}
        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{recipe.title}</h1>
            {canWrite && (
              <button
                type="button"
                aria-pressed={favorite}
                aria-label={favorite ? "Aus Favoriten entfernen" : "Als Favorit merken"}
                className="rounded-full p-2 hover:bg-surface-2"
                onClick={() =>
                  start(async () => {
                    setFavorite(!favorite);
                    const res = await toggleFavorite(recipe.id, !favorite);
                    if (res.error) {
                      setFavorite(favorite);
                      toast(res.error, "error");
                    }
                  })
                }
              >
                <Star className={cn("size-5", favorite ? "fill-accent-meals text-accent-meals" : "text-fg-subtle")} aria-hidden />
              </button>
            )}
          </div>
          {recipe.description && <p className="mt-1.5 text-[15px] text-fg-muted">{recipe.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
            {time > 0 && (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-4" aria-hidden />
                {recipe.prepMinutes ? `${recipe.prepMinutes} Min. Vorbereitung` : ""}
                {recipe.prepMinutes && recipe.cookMinutes ? " · " : ""}
                {recipe.cookMinutes ? `${recipe.cookMinutes} Min. Kochen` : ""}
              </span>
            )}
            {recipe.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {canWrite && (
              <Button size="sm" onClick={() => setSheet("plan")}>
                <CalendarPlus className="size-4" aria-hidden /> In den Essensplan
              </Button>
            )}
            {canShop && recipe.ingredients.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => setSheet("shopping")}>
                <ShoppingCart className="size-4" aria-hidden /> Zutaten einkaufen
              </Button>
            )}
            {canWrite && (
              <Button size="sm" variant="ghost" onClick={() => setSheet("edit")}>
                <Pencil className="size-4" aria-hidden /> Bearbeiten
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <Card className="h-fit p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Zutaten</h2>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Weniger Portionen" className="inline-flex size-8 items-center justify-center rounded-full bg-surface-2" onClick={() => setServings(Math.max(1, servings - 1))}>
                <Minus className="size-4" aria-hidden />
              </button>
              <span className="w-20 text-center text-[14px] font-medium tabular-nums">{servings} Portionen</span>
              <button type="button" aria-label="Mehr Portionen" className="inline-flex size-8 items-center justify-center rounded-full bg-surface-2" onClick={() => setServings(Math.min(50, servings + 1))}>
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          </div>
          {recipe.ingredients.length === 0 ? (
            <p className="text-sm text-fg-muted">Keine Zutaten hinterlegt.</p>
          ) : (
            <ul className="grid gap-1.5">
              {recipe.ingredients.map((i) => {
                const have = pantry && inPantry.has(i.name.trim().toLowerCase());
                return (
                  <li key={i.id} className="flex items-baseline gap-2 text-[15px]">
                    <span className="w-20 shrink-0 text-right font-semibold tabular-nums">{formatQuantity(scale(i.quantity, factor), i.unit)}</span>
                    <span className="min-w-0 flex-1">
                      {i.name}
                      {i.note && <span className="text-fg-muted">, {i.note}</span>}
                    </span>
                    {have && <Check className="size-4 shrink-0 self-center text-success" aria-label="im Vorrat" />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-[15px] font-semibold">Zubereitung</h2>
          {recipe.steps.length === 0 ? (
            <p className="text-sm text-fg-muted">Keine Schritte hinterlegt.</p>
          ) : (
            <ol className="grid gap-3">
              {recipe.steps.map((s, idx) =>
                s.endsWith(":") ? (
                  <li key={idx} className="pt-2 text-[13px] font-semibold uppercase tracking-wide text-fg-subtle">
                    {s.slice(0, -1)}
                  </li>
                ) : (
                  <li key={idx} className="flex gap-3">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-meals/15 text-[13px] font-semibold text-accent-meals">
                      {recipe.steps.slice(0, idx + 1).filter((x) => !x.endsWith(":")).length}
                    </span>
                    <p className="text-[15px] leading-relaxed">{s}</p>
                  </li>
                ),
              )}
            </ol>
          )}
          {recipe.notes && (
            <div className="mt-4 rounded-lg bg-surface-2 p-3 text-[14px]">
              <p className="mb-1 flex items-center gap-1.5 font-medium">
                <ChefHat className="size-4" aria-hidden /> Unsere Notizen
              </p>
              <p className="whitespace-pre-line text-fg-muted">{recipe.notes}</p>
            </div>
          )}
          {recipe.sourceUrl && (
            <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg">
              <ExternalLink className="size-4" aria-hidden /> Originalrezept
            </a>
          )}
        </Card>
      </div>

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet === "edit" && (
          <SheetContent title="Rezept bearbeiten">
            <RecipeForm initial={formValues} onSaved={() => done()} />
          </SheetContent>
        )}
        {sheet === "plan" && (
          <SheetContent title="In den Essensplan">
            <MealEntryForm
              initial={{ date: today, slot: "dinner", recipeId: recipe.id, title: "", servings, notes: "" }}
              recipes={[{ id: recipe.id, title: recipe.title, servings: recipe.servings }]}
              onDone={done}
            />
          </SheetContent>
        )}
        {sheet === "shopping" && pantry && (
          <SheetContent title={`Zutaten für ${servings} Portionen`}>
            <ShoppingPreview
              meals={[{ entryId: "", recipeId: recipe.id, recipeTitle: recipe.title, recipeServings: recipe.servings, servings, cooked: false, ingredients: recipe.ingredients }]}
              pantry={pantry}
              stores={stores}
              onDone={done}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
