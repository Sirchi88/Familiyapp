"use client";

import { useState, useTransition } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatQuantity } from "@/lib/quantities";
import { cn } from "@/lib/utils";
import { addItemsToList } from "@/features/shopping/actions";
import { computeShoppingNeeds, type PantryStock, type PlannedMeal } from "./planning";

/**
 * Prozess A: Zutaten der geplanten Gerichte (abzüglich Vorrat) prüfen und
 * auf die Einkaufsliste übernehmen. Nichts wird ohne Bestätigung angelegt.
 */
export function ShoppingPreview({
  meals,
  pantry,
  stores,
  onDone,
}: {
  meals: PlannedMeal[];
  pantry: PantryStock[];
  stores: { id: string; name: string }[];
  onDone: () => void;
}) {
  const toast = useToast();
  const needs = computeShoppingNeeds(meals, pantry);
  const [selected, setSelected] = useState(() => new Set(needs.filter((n) => !n.covered && !n.basic).map((n) => n.key)));
  const [storeId, setStoreId] = useState("");
  const [pending, start] = useTransition();

  if (needs.length === 0) {
    return <EmptyState icon={ShoppingCart} title="Keine Zutaten" description="Die geplanten Gerichte haben keine hinterlegten Zutaten (oder sind schon gekocht)." />;
  }

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const submit = () =>
    start(async () => {
      const items = needs
        .filter((n) => selected.has(n.key))
        .map((n) => ({
          name: n.name,
          quantity: n.toBuy ?? n.required,
          unit: n.toBuy !== null || n.required !== null ? n.unit : null,
          note: n.recipes.length ? `für ${n.recipes.join(", ")}`.slice(0, 200) : "",
          storeId: storeId || null,
          sourceRecipeId: n.recipeIds.length === 1 ? n.recipeIds[0] : null,
          sourceMealId: null,
        }));
      const res = await addItemsToList(items);
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Auf der Einkaufsliste");
        onDone();
      }
    });

  return (
    <div className="grid gap-4">
      <p className="text-sm text-fg-muted">
        Vorrätiges ist bereits abgezogen. Grundzutaten wie Salz oder Öl sind nicht vorausgewählt.
      </p>
      <ul className="grid gap-1">
        {needs.map((n) => {
          const on = selected.has(n.key);
          return (
            <li key={n.key}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(n.key)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2", !on && "opacity-60")}
              >
                <span className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-md border-2", on ? "border-accent-shopping bg-accent-shopping text-white" : "border-border-strong")}>
                  {on && <Check className="size-3.5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">
                    {(n.toBuy ?? n.required) !== null && <strong className="tabular-nums">{formatQuantity(n.toBuy ?? n.required, n.unit)} </strong>}
                    {n.name}
                  </span>
                  <span className="block truncate text-[12px] text-fg-muted">
                    {n.covered ? "Im Vorrat ausreichend" : n.inStock ? `Im Vorrat: ${formatQuantity(n.inStock, n.unit)}` : n.recipes.join(", ")}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {stores.length > 0 && (
        <Field label="Markt" htmlFor="preview-store">
          <Select id="preview-store" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            <option value="">Überall</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                Nur bei {s.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Button onClick={submit} loading={pending} disabled={selected.size === 0}>
        <ShoppingCart className="size-4" aria-hidden /> {selected.size} {selected.size === 1 ? "Artikel" : "Artikel"} auf die Einkaufsliste
      </Button>
    </div>
  );
}
