"use client";

import Link from "next/link";
import { Check, UtensilsCrossed } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { dayLabel } from "@/features/calendar/view-utils";
import { SLOT_LABELS, type MealSlot } from "@/features/meals/schemas";
import { cn } from "@/lib/utils";
import { TileShell } from "./tile-shell";

export interface MealsTileData {
  today: string;
  entries: { id: string; date: string; slot: MealSlot; title: string; recipeId: string | null; cooked: boolean }[];
}

export function MealsTile({ data }: { data: MealsTileData }) {
  const days = [...new Set(data.entries.map((e) => e.date))].slice(0, 3);
  return (
    <TileShell title="Essensplan" icon={UtensilsCrossed} accent="bg-accent-meals/12 text-accent-meals" href="/essen" hrefLabel="Woche">
      {days.length === 0 ? (
        <EmptyState icon={UtensilsCrossed} title="Noch nichts geplant" description="Plane die Gerichte der Woche im Bereich Essen." />
      ) : (
        <div className="grid gap-3">
          {days.map((day) => (
            <section key={day}>
              <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">
                {day === data.today ? "Heute" : dayLabel(day, { weekday: "long" })}
              </h3>
              <ul className="grid gap-1">
                {data.entries
                  .filter((e) => e.date === day)
                  .map((e) => (
                    <li key={e.id} className="flex items-center gap-2 text-[15px]">
                      <span className="w-24 shrink-0 text-[13px] text-fg-muted">{SLOT_LABELS[e.slot]}</span>
                      {e.recipeId ? (
                        <Link href={`/essen/rezept/${e.recipeId}`} className={cn("min-w-0 flex-1 truncate font-medium hover:underline", e.cooked && "text-fg-subtle line-through")}>
                          {e.title}
                        </Link>
                      ) : (
                        <span className={cn("min-w-0 flex-1 truncate font-medium", e.cooked && "text-fg-subtle line-through")}>{e.title}</span>
                      )}
                      {e.cooked && <Check className="size-4 text-accent-meals" aria-label="gekocht" />}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </TileShell>
  );
}
