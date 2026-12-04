"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChefHat, ChevronLeft, ChevronRight, Clock, Plus, Search, ShoppingCart, Star, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { FilterChips, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { addDays } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { dayLabel, eachDay, isoWeek } from "@/features/calendar/view-utils";
import { cookMeal, uncookMeal } from "./actions";
import type { MealEntryView, RecipeSummary } from "./data";
import { MealEntryForm, type MealEntryValues } from "./meal-entry-form";
import { pantryCoverage, type PantryStock, type PlannedMeal } from "./planning";
import { RecipeForm, emptyRecipe } from "./recipe-form";
import { SLOT_LABELS } from "./schemas";
import { ShoppingPreview } from "./shopping-preview";

type Tab = "plan" | "rezepte";
type SheetState = { mode: "entry"; values: MealEntryValues } | { mode: "recipe" } | { mode: "shopping" } | { mode: "cook"; entry: MealEntryView } | null;

interface Props {
  tab: Tab;
  weekStart: string;
  today: string;
  entries: MealEntryView[];
  recipes: RecipeSummary[];
  pantry: PantryStock[] | null;
  stores: { id: string; name: string }[];
}

export const toPlanned = (e: MealEntryView): PlannedMeal => ({
  entryId: e.id,
  recipeId: e.recipeId,
  recipeTitle: e.title,
  recipeServings: e.recipeServings,
  servings: e.servings,
  cooked: e.cooked,
  ingredients: e.ingredients,
});

export function MealsPage({ tab, weekStart, today, entries, recipes, pantry, stores }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { permissions } = useFamily();
  const canWrite = hasAccess(permissions.meals, "write");
  const canShop = hasAccess(permissions.shopping, "write") && pantry !== null;
  const [sheet, setSheet] = useState<SheetState>(null);
  const done = () => {
    setSheet(null);
    router.refresh();
  };

  const go = (t: Tab, woche = weekStart) => router.push(`${pathname}?tab=${t}${t === "plan" ? `&woche=${woche}` : ""}`, { scroll: false });
  const start = parsePlainDate(weekStart);
  const days = eachDay(start, addDays(start, 6));
  const openRecipeMeals = entries.filter((e) => e.recipeId && !e.cooked);

  const newEntry = (date: string): MealEntryValues => ({ date, slot: "dinner", recipeId: null, title: "", servings: 4, notes: "" });

  return (
    <div>
      <PageHeader
        title="Essen"
        description={tab === "plan" ? `Essensplan KW ${isoWeek(start)}` : `${recipes.length} Rezepte`}
        actions={
          canWrite &&
          (tab === "rezepte" ? (
            <Button size="sm" onClick={() => setSheet({ mode: "recipe" })}>
              <Plus className="size-4" aria-hidden /> Rezept
            </Button>
          ) : (
            <Button size="sm" onClick={() => setSheet({ mode: "entry", values: newEntry(today >= days[0] && today <= days[6] ? today : days[0]) })}>
              <Plus className="size-4" aria-hidden /> Gericht
            </Button>
          ))
        }
      />
      <SegmentedTabs
        value={tab}
        onChange={(t) => go(t)}
        tabs={[
          { value: "plan", label: "Wochenplan" },
          { value: "rezepte", label: "Rezepte", count: recipes.length },
        ]}
      />

      {tab === "plan" ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" aria-label="Vorherige Woche" onClick={() => go("plan", formatPlainDate(addDays(start, -7)))}>
                <ChevronLeft className="size-5" aria-hidden />
              </Button>
              <span className="min-w-36 text-center text-[15px] font-semibold">
                {dayLabel(days[0], { day: "numeric", month: "short" })} – {dayLabel(days[6], { day: "numeric", month: "short" })}
              </span>
              <Button variant="ghost" size="icon" aria-label="Nächste Woche" onClick={() => go("plan", formatPlainDate(addDays(start, 7)))}>
                <ChevronRight className="size-5" aria-hidden />
              </Button>
              {!(today >= days[0] && today <= days[6]) && (
                <Button variant="outline" size="sm" onClick={() => go("plan", "")}>
                  Diese Woche
                </Button>
              )}
            </div>
            {canShop && openRecipeMeals.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setSheet({ mode: "shopping" })}>
                <ShoppingCart className="size-4" aria-hidden /> Zutaten einkaufen
              </Button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {days.map((day) => {
              const list = entries.filter((e) => e.date === day);
              const isToday = day === today;
              return (
                <Card key={day} className={cn("p-3", isToday && "ring-2 ring-accent-meals/50")}>
                  <div className="mb-1 flex items-center justify-between px-1">
                    <h2 className={cn("text-[15px] font-semibold", isToday && "text-accent-meals")}>
                      {isToday ? "Heute · " : ""}
                      {dayLabel(day, { weekday: "long", day: "numeric", month: "short" })}
                    </h2>
                    {canWrite && (
                      <button type="button" aria-label={`Gericht am ${dayLabel(day)} eintragen`} className="inline-flex size-8 items-center justify-center rounded-full text-fg-muted hover:bg-surface-2" onClick={() => setSheet({ mode: "entry", values: newEntry(day) })}>
                        <Plus className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  {list.length === 0 ? (
                    <p className="px-1 py-2 text-sm text-fg-subtle">Noch nichts geplant</p>
                  ) : (
                    <ul className="grid gap-1">
                      {list.map((e) => (
                        <MealRow
                          key={e.id}
                          entry={e}
                          canWrite={canWrite}
                          onEdit={() => setSheet({ mode: "entry", values: { id: e.id, date: e.date, slot: e.slot, recipeId: e.recipeId, title: e.recipeId ? "" : e.title, servings: e.servings, notes: e.notes ?? "" } })}
                          onCook={() => setSheet({ mode: "cook", entry: e })}
                        />
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <RecipeList recipes={recipes} pantry={pantry} />
      )}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "entry" && (
          <SheetContent title={sheet.values.id ? "Gericht bearbeiten" : "Gericht eintragen"}>
            <MealEntryForm initial={sheet.values} recipes={recipes} onDone={done} />
          </SheetContent>
        )}
        {sheet?.mode === "recipe" && (
          <SheetContent title="Neues Rezept">
            <RecipeForm initial={emptyRecipe()} onSaved={(id) => router.push(`/essen/rezept/${id}`)} />
          </SheetContent>
        )}
        {sheet?.mode === "shopping" && pantry && (
          <SheetContent title="Zutaten für diese Woche" description="Gerichte, die noch nicht gekocht wurden.">
            <ShoppingPreview meals={openRecipeMeals.map(toPlanned)} pantry={pantry} stores={stores} onDone={done} />
          </SheetContent>
        )}
        {sheet?.mode === "cook" && (
          <SheetContent title={sheet.entry.title}>
            <CookDialog entry={sheet.entry} canDeduct={canShop} onDone={done} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function MealRow({ entry: e, canWrite, onEdit, onCook }: { entry: MealEntryView; canWrite: boolean; onEdit: () => void; onCook: () => void }) {
  return (
    <li className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={e.cooked}
        aria-label={`${e.title} ${e.cooked ? "als nicht gekocht markieren" : "als gekocht markieren"}`}
        disabled={!canWrite}
        onClick={onCook}
        className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2", e.cooked ? "border-accent-meals bg-accent-meals text-white" : "border-border-strong hover:border-accent-meals")}
      >
        {e.cooked && <Check className="size-3.5" aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium uppercase tracking-wide text-fg-subtle">
          {SLOT_LABELS[e.slot]} · {e.servings} Port.
        </p>
        {e.recipeId ? (
          <Link href={`/essen/rezept/${e.recipeId}`} className={cn("block truncate text-[15px] font-medium hover:underline", e.cooked && "text-fg-subtle line-through")}>
            {e.title}
          </Link>
        ) : (
          <p className={cn("truncate text-[15px] font-medium", e.cooked && "text-fg-subtle line-through")}>{e.title}</p>
        )}
        {e.notes && <p className="truncate text-[13px] text-fg-muted">{e.notes}</p>}
      </div>
      {canWrite && (
        <button type="button" className="rounded-md px-2 py-1 text-[13px] font-medium text-fg-muted hover:bg-surface-2 hover:text-fg" onClick={onEdit}>
          Ändern
        </button>
      )}
    </li>
  );
}

function CookDialog({ entry, canDeduct, onDone }: { entry: MealEntryView; canDeduct: boolean; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Gespeichert");
        onDone();
      }
    });

  if (entry.cooked) {
    return (
      <div className="grid gap-3">
        <p className="text-[15px] text-fg-muted">Dieses Gericht ist als gekocht markiert.</p>
        <Button variant="outline" loading={pending} onClick={() => run(() => uncookMeal(entry.id))}>
          Wieder als offen markieren
        </Button>
      </div>
    );
  }
  const deductPossible = canDeduct && entry.recipeId && entry.ingredients.some((i) => i.quantity !== null);
  return (
    <div className="grid gap-3">
      <p className="text-[15px] text-fg-muted">Als gekocht markieren?</p>
      {deductPossible && (
        <Button loading={pending} onClick={() => run(() => cookMeal(entry.id, true))}>
          Gekocht – Zutaten vom Vorrat abziehen
        </Button>
      )}
      <Button variant={deductPossible ? "outline" : "primary"} loading={pending} onClick={() => run(() => cookMeal(entry.id, false))}>
        {deductPossible ? "Gekocht – Vorrat nicht ändern" : "Als gekocht markieren"}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rezepte
// ---------------------------------------------------------------------------

function RecipeList({ recipes, pantry }: { recipes: RecipeSummary[]; pantry: PantryStock[] | null }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const tagCounts = new Map<string, number>();
  for (const r of recipes) for (const t of r.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);

  const withCoverage = recipes.map((r) => ({ recipe: r, coverage: pantry ? pantryCoverage(r.ingredients, pantry) : null }));
  const q = query.trim().toLowerCase();
  const list = withCoverage
    .filter(({ recipe: r }) => !q || r.title.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)) || r.tags.some((t) => t.toLowerCase().includes(q)))
    .filter(({ recipe: r, coverage: c }) =>
      filter === "all" ? true : filter === "fav" ? r.favorite : filter === "pantry" ? c !== null && c.total > 0 && c.have / c.total >= 0.6 : r.tags.includes(filter),
    )
    .sort((a, b) => (filter === "pantry" && a.coverage && b.coverage ? b.coverage.have / Math.max(b.coverage.total, 1) - a.coverage.have / Math.max(a.coverage.total, 1) : 0));

  if (recipes.length === 0) {
    return (
      <Card>
        <EmptyState icon={ChefHat} title="Noch keine Rezepte" description="Lege eure Lieblingsrezepte an oder übernimm sie per Link von einer Rezeptseite." />
      </Card>
    );
  }

  return (
    <>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <Input aria-label="Rezepte durchsuchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rezept, Zutat oder Schlagwort" />
      </div>
      <FilterChips
        label="Rezepte filtern"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "Alle" },
          { value: "fav", label: "Favoriten" },
          ...(pantry ? [{ value: "pantry", label: "Mit Vorrat kochbar" }] : []),
          ...topTags.map((t) => ({ value: t, label: t })),
        ]}
      />
      {list.length === 0 ? (
        <Card>
          <EmptyState icon={UtensilsCrossed} title="Keine passenden Rezepte" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(({ recipe: r, coverage: c }) => {
            const time = (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0);
            return (
              <Link key={r.id} href={`/essen/rezept/${r.id}`} className="group">
                <Card className="flex h-full gap-3 overflow-hidden p-0 transition-shadow group-hover:shadow-pop">
                  <div className="relative w-24 shrink-0 bg-accent-meals/10 sm:w-28">
                    {r.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- externe Rezeptbilder, keine Optimierung nötig
                      <img src={r.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    ) : (
                      <ChefHat className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 text-accent-meals/60" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 py-3 pr-3">
                    <p className="flex items-start gap-1.5 text-[15px] font-semibold leading-snug">
                      <span className="line-clamp-2">{r.title}</span>
                      {r.favorite && <Star className="mt-0.5 size-3.5 shrink-0 fill-accent-meals text-accent-meals" aria-label="Favorit" />}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-fg-muted">
                      {time > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden /> {time} Min.
                        </span>
                      )}
                      <span>{r.servings} Port.</span>
                    </p>
                    {c && c.total > 0 && (
                      <p className={cn("mt-1 text-[12px] font-medium", c.have === c.total ? "text-success" : "text-fg-subtle")}>
                        {c.have}/{c.total} Zutaten im Vorrat
                      </p>
                    )}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
