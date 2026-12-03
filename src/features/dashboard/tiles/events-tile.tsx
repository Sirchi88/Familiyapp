"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { useFamily } from "@/components/layout/family-provider";
import { EventRow, occurrenceColor } from "@/features/calendar/event-chip";
import type { Occurrence } from "@/features/calendar/occurrences";
import { dayLabel } from "@/features/calendar/view-utils";
import { TileShell } from "./tile-shell";

export interface EventsTileData {
  today: string;
  occurrences: Occurrence[];
  categoryColors: [string, string][];
}

export function EventsTile({ data }: { data: EventsTileData }) {
  const { members } = useFamily();
  const categoryColors = new Map(data.categoryColors);
  const memberColors = new Map(members.map((m) => [m.id, m.color]));
  const byDay = new Map<string, Occurrence[]>();
  for (const o of data.occurrences) {
    const day = o.startDate < data.today ? data.today : o.startDate;
    byDay.set(day, [...(byDay.get(day) ?? []), o]);
  }
  const days = [...byDay.entries()].slice(0, 4);

  return (
    <TileShell title="Nächste Termine" icon={CalendarDays} accent="bg-accent-calendar/12 text-accent-calendar" href="/kalender" hrefLabel="Kalender">
      {days.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Keine Termine in den nächsten 7 Tagen" description="Neue Termine legst du im Kalender an." />
      ) : (
        <div className="grid gap-3">
          {days.map(([day, list]) => (
            <section key={day}>
              <h3 className="mb-1 px-1 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">
                {day === data.today ? "Heute" : dayLabel(day, { weekday: "long", day: "numeric", month: "short" })}
              </h3>
              <ul>
                {list.slice(0, 5).map((o) => (
                  <li key={o.key}>
                    <Link href={`/kalender?ansicht=tag&datum=${day}`} className="block rounded-md hover:bg-surface-2">
                      <EventRow occurrence={o} color={occurrenceColor(o, categoryColors, memberColors)} members={members} compact />
                    </Link>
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
