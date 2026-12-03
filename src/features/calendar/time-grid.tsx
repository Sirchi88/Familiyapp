"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Holiday } from "@/lib/holidays";
import type { Occurrence } from "./occurrences";
import { occurrencesOnDay } from "./occurrences";
import { dayLabel } from "./view-utils";

const HOUR_PX = 52;

interface Placed {
  o: Occurrence;
  top: number;
  height: number;
  col: number;
  cols: number;
}

/** Überlappende Termine nebeneinander anordnen. */
function layoutDay(list: Occurrence[], day: string): Placed[] {
  const items = list
    .filter((o) => !o.allDay)
    .map((o) => {
      const startMin = o.startDate < day ? 0 : toMin(o.startTime);
      const endMin = o.endDate > day ? 24 * 60 : Math.max(toMin(o.endTime), startMin + 20);
      return { o, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const placed: Placed[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns: number[] = [];
    const assigned = cluster.map((it) => {
      let col = columns.findIndex((end) => end <= it.startMin);
      if (col === -1) {
        col = columns.length;
        columns.push(it.endMin);
      } else columns[col] = it.endMin;
      return { it, col };
    });
    for (const { it, col } of assigned) {
      placed.push({ o: it.o, top: (it.startMin / 60) * HOUR_PX, height: ((it.endMin - it.startMin) / 60) * HOUR_PX, col, cols: columns.length });
    }
    cluster = [];
  };
  for (const it of items) {
    if (it.startMin >= clusterEnd && cluster.length) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.endMin);
  }
  if (cluster.length) flush();
  return placed;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function TimeGrid({
  days,
  today,
  nowMinutes,
  occurrences,
  holidays,
  colorOf,
  onOpen,
  onCreateAt,
}: {
  days: string[];
  today: string;
  nowMinutes: number;
  occurrences: Occurrence[];
  holidays: Map<string, Holiday>;
  colorOf: (o: Occurrence) => string;
  onOpen: (o: Occurrence) => void;
  onCreateAt: (day: string, time: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: HOUR_PX * 7 - 8 });
  }, []);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
      {/* Kopf mit Tagen und ganztägigen Terminen */}
      <div className="grid border-b border-border" style={{ gridTemplateColumns: `48px repeat(${days.length}, minmax(0, 1fr))` }}>
        <div />
        {days.map((day) => {
          const allDay = occurrencesOnDay(occurrences, day).filter((o) => o.allDay);
          const holiday = holidays.get(day);
          return (
            <div key={day} className="min-w-0 border-l border-border px-1.5 py-2">
              <p className={cn("text-center text-[12px] font-medium text-fg-muted", day === today && "text-accent-calendar")}>
                {dayLabel(day, { weekday: "short" })}{" "}
                <span className={cn("tabular-nums", day === today && "rounded-full bg-accent-calendar px-1.5 text-white")}>{Number(day.slice(8))}</span>
              </p>
              {holiday && <p className="truncate text-center text-[11px] text-accent-family">{holiday.name}</p>}
              <div className="mt-1 grid gap-0.5">
                {allDay.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => onOpen(o)}
                    className="truncate rounded px-1.5 py-0.5 text-left text-[12px] font-medium"
                    style={{ backgroundColor: `${colorOf(o)}26`, color: "var(--fg)" }}
                  >
                    {o.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div ref={scrollRef} className="relative max-h-[calc(100dvh-280px)] min-h-[420px] overflow-y-auto">
        <div className="grid" style={{ gridTemplateColumns: `48px repeat(${days.length}, minmax(0, 1fr))`, height: HOUR_PX * 24 }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-fg-subtle" style={{ top: h * HOUR_PX }}>
                {h > 0 ? `${String(h).padStart(2, "0")}:00` : ""}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day}
              className="relative border-l border-border"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const min = Math.floor(((e.clientY - rect.top) / HOUR_PX) * 2) * 30;
                onCreateAt(day, `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
              }}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="absolute inset-x-0 border-t border-border/60" style={{ top: h * HOUR_PX }} />
              ))}
              {day === today && (
                <div className="absolute inset-x-0 z-10 flex items-center" style={{ top: (nowMinutes / 60) * HOUR_PX }} aria-hidden>
                  <span className="-ml-1 size-2 rounded-full bg-danger" />
                  <span className="h-px flex-1 bg-danger" />
                </div>
              )}
              {layoutDay(occurrencesOnDay(occurrences, day), day).map(({ o, top, height, col, cols }) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(o);
                  }}
                  className="absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left text-[12px] leading-tight shadow-sm hover:brightness-95"
                  style={{
                    top: top + 1,
                    height: Math.max(height - 2, 20),
                    left: `calc(${(col / cols) * 100}% + 2px)`,
                    width: `calc(${100 / cols}% - 4px)`,
                    backgroundColor: `color-mix(in srgb, ${colorOf(o)} 16%, var(--surface))`,
                    borderLeftColor: colorOf(o),
                  }}
                >
                  <span className="block truncate font-medium">{o.title}</span>
                  {height > 34 && <span className="block truncate tabular-nums text-fg-muted">{o.startTime}–{o.endTime}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
