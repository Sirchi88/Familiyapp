"use client";

import { useState, useTransition } from "react";
import { ChefHat, Minus, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { deleteMealEntry, saveMealEntry } from "./actions";
import { MEAL_SLOTS, SLOT_LABELS, type MealSlot } from "./schemas";

export interface MealEntryValues {
  id?: string;
  date: string;
  slot: MealSlot;
  recipeId: string | null;
  title: string;
  servings: number;
  notes: string;
}

export function MealEntryForm({
  initial,
  recipes,
  onDone,
}: {
  initial: MealEntryValues;
  recipes: { id: string; title: string; servings: number }[];
  onDone: () => void;
}) {
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [mode, setMode] = useState<"recipe" | "text">(initial.recipeId || (recipes.length > 0 && !initial.title) ? "recipe" : "text");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const set = <K extends keyof MealEntryValues>(k: K, value: MealEntryValues[K]) => setV((p) => ({ ...p, [k]: value }));

  const matches = recipes.filter((r) => r.title.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveMealEntry({
        id: v.id,
        date: v.date,
        slot: v.slot,
        recipeId: mode === "recipe" ? v.recipeId : null,
        title: mode === "text" ? v.title : null,
        servings: v.servings,
        notes: v.notes,
      });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else setError(res.fieldErrors?.title ?? res.error);
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Tag" htmlFor="meal-date">
          <Input id="meal-date" type="date" value={v.date} onChange={(e) => e.target.value && set("date", e.target.value)} />
        </Field>
        <Field label="Portionen" htmlFor="meal-servings">
          <div className="flex h-11 items-center gap-1">
            <button type="button" aria-label="Weniger Portionen" className="inline-flex size-9 items-center justify-center rounded-full bg-surface-2" onClick={() => set("servings", Math.max(1, v.servings - 1))}>
              <Minus className="size-4" aria-hidden />
            </button>
            <span id="meal-servings" className="w-8 text-center text-[16px] font-semibold tabular-nums">
              {v.servings}
            </span>
            <button type="button" aria-label="Mehr Portionen" className="inline-flex size-9 items-center justify-center rounded-full bg-surface-2" onClick={() => set("servings", Math.min(50, v.servings + 1))}>
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        </Field>
      </div>

      <div className="flex gap-1.5" role="radiogroup" aria-label="Mahlzeit">
        {MEAL_SLOTS.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={v.slot === s}
            onClick={() => set("slot", s)}
            className={cn("h-9 flex-1 rounded-full text-[13px] font-medium", v.slot === s ? "bg-accent-meals text-white" : "bg-surface-2 text-fg-muted")}
          >
            {SLOT_LABELS[s]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="tablist">
        {(["recipe", "text"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn("h-9 rounded-md text-sm font-medium text-fg-muted", mode === m && "bg-surface text-fg shadow-card")}>
            {m === "recipe" ? "Aus Rezepten" : "Freier Eintrag"}
          </button>
        ))}
      </div>

      {mode === "recipe" ? (
        recipes.length === 0 ? (
          <p className="rounded-lg bg-surface-2 p-3 text-sm text-fg-muted">Noch keine Rezepte vorhanden. Lege unter „Rezepte“ eines an oder nutze den freien Eintrag.</p>
        ) : (
          <div className="grid gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <Input aria-label="Rezept suchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rezept suchen" />
            </div>
            <ul className="max-h-64 overflow-y-auto rounded-lg border border-border" role="listbox" aria-label="Rezepte">
              {matches.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={v.recipeId === r.id}
                    onClick={() => setV((p) => ({ ...p, recipeId: r.id, servings: p.id ? p.servings : r.servings }))}
                    className={cn("flex w-full items-center gap-2 px-3 py-2.5 text-left text-[15px]", v.recipeId === r.id ? "bg-accent-meals/12 font-medium" : "hover:bg-surface-2")}
                  >
                    <ChefHat className="size-4 shrink-0 text-accent-meals" aria-hidden />
                    <span className="truncate">{r.title}</span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && <li className="px-3 py-3 text-sm text-fg-muted">Kein Rezept gefunden.</li>}
            </ul>
            {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
          </div>
        )
      ) : (
        <Field label="Gericht" htmlFor="meal-title" error={error}>
          <Input id="meal-title" value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="z. B. Reste, Pizza bestellen, bei Oma" />
        </Field>
      )}

      <Field label="Notiz" htmlFor="meal-notes">
        <Input id="meal-notes" value={v.notes} onChange={(e) => set("notes", e.target.value)} placeholder="optional" />
      </Field>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {v.id ? (
          <Button
            type="button"
            variant="ghost"
            className="text-danger"
            onClick={() =>
              start(async () => {
                const res = await deleteMealEntry(v.id!);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Entfernt");
                  onDone();
                }
              })
            }
          >
            <Trash2 className="size-4" aria-hidden /> Aus Plan entfernen
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {v.id ? "Speichern" : "Eintragen"}
        </Button>
      </div>
    </form>
  );
}
