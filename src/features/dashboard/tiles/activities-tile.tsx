"use client";

import Link from "next/link";
import { Map } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { WeatherIcon as WeatherIconKey } from "@/lib/weather/codes";
import { dayLabel } from "@/features/calendar/view-utils";
import { TileShell } from "./tile-shell";
import { WeatherIcon } from "./weather-icon";

export interface ActivitiesTileData {
  today: string;
  upcoming: { id: string; title: string; date: string; startTime: string | null; emoji: string; packed: number; packTotal: number; weatherIcon: WeatherIconKey | null; hint: string | null }[];
  ideas: number;
}

export function ActivitiesTile({ data }: { data: ActivitiesTileData }) {
  return (
    <TileShell title="Familienaktivitäten" icon={Map} accent="bg-accent-trips/12 text-accent-trips" href="/ausfluege" hrefLabel="Ausflüge">
      {data.upcoming.length === 0 ? (
        <EmptyState icon={Map} title="Kein Ausflug geplant" description={data.ideas > 0 ? `${data.ideas} ${data.ideas === 1 ? "Idee wartet" : "Ideen warten"} auf einen Termin.` : "Plant einen Ausflug in der Umgebung."} />
      ) : (
        <ul className="grid gap-1">
          {data.upcoming.map((o) => (
            <li key={o.id}>
              <Link href={`/ausfluege/${o.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                <span className="text-xl" aria-hidden>
                  {o.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{o.title}</span>
                  <span className="block truncate text-[12px] text-fg-muted">
                    {[o.date === data.today ? "Heute" : dayLabel(o.date, { weekday: "short", day: "numeric", month: "short" }), o.startTime ? `${o.startTime} Uhr` : null, o.packTotal ? `Gepackt ${o.packed}/${o.packTotal}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {o.hint && <span className="block truncate text-[12px] font-medium text-warning">{o.hint}</span>}
                </span>
                {o.weatherIcon && <WeatherIcon icon={o.weatherIcon} className="size-5 shrink-0 text-fg-muted" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </TileShell>
  );
}
