"use client";

import { cn } from "@/lib/utils";
import type { Holiday } from "@/lib/holidays";
import type { Occurrence } from "./occurrences";
import { occurrencesOnDay } from "./occurrences";
import { eachDay } from "./view-utils";
import type { PlainDate } from "@/lib/dates";

const WEEKDAY_HEAD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function MonthView({
  from,
  to,
  month,
  selected,
  today,
  occurrences,
  holidays,
  schoolHolidayDays,
  colorOf,
  onSelectDay,
  onOpen,
}: {
  from: PlainDate;
  to: PlainDate;
  month: number;
  selected: string;
  today: string;
  occurrences: Occurrence[];
  holidays: Map<string, Holiday>;
  schoolHolidayDays: Map<string, string>;
  colorOf: (o: Occurrence) => string;
  onSelectDay: (day: string) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const days = eachDay(from, to);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
      <div className="grid grid-cols-7 border-b border-border bg-surface-2/40">
        {WEEKDAY_HEAD.map((d, i) => (
          <div key={d} className={cn("py-2 text-center text-[12px] font-medium text-fg-muted", i >= 5 && "text-fg-subtle")}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, idx) => {
          const list = occurrencesOnDay(occurrences, day);
          const inMonth = Number(day.slice(5, 7)) === month;
          const holiday = holidays.get(day);
          const school = schoolHolidayDays.get(day);
          const isSelected = day === selected;
          const isToday = day === today;
          return (
            <div
              key={day}
              role="button"
              tabIndex={0}
              aria-label={`${day}${holiday ? `, ${holiday.name}` : ""}, ${list.length} Termine`}
              aria-pressed={isSelected}
              onClick={() => onSelectDay(day)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectDay(day)}
              className={cn(
                "relative flex min-h-[58px] cursor-pointer flex-col gap-0.5 border-border p-1 outline-none transition-colors sm:min-h-[104px] sm:p-1.5",
                idx % 7 !== 6 && "border-r",
                idx < days.length - 7 && "border-b",
                !inMonth && "bg-surface-2/40",
                school && inMonth && "bg-accent-trips/[0.06]",
                isSelected && "bg-accent-calendar/[0.08]",
                "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full text-[13px] tabular-nums",
                    !inMonth && "text-fg-subtle",
                    holiday && !holiday.partial && "font-semibold text-accent-family",
                    isToday && "bg-accent-calendar font-semibold text-white",
                  )}
                >
                  {Number(day.slice(8))}
                </span>
              </div>
              {holiday && <p className={cn("hidden truncate text-[11px] leading-tight sm:block", holiday.partial ? "text-fg-subtle" : "text-accent-family")}>{holiday.name}</p>}
              {school && !holiday && <p className="hidden truncate text-[11px] leading-tight text-accent-trips sm:block">{school}</p>}
              {/* Desktop: Termin-Labels */}
              <div className="hidden flex-col gap-0.5 sm:flex">
                {list.slice(0, 3).map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(o);
                    }}
                    className="flex items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[12px] hover:bg-surface-2"
                    style={o.allDay ? { backgroundColor: `${colorOf(o)}22` } : undefined}
                  >
                    {!o.allDay && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: colorOf(o) }} />}
                    {!o.allDay && <span className="tabular-nums text-fg-muted">{o.startTime}</span>}
                    <span className="truncate">{o.title}</span>
                  </button>
                ))}
                {list.length > 3 && <span className="px-1 text-[11px] text-fg-muted">+{list.length - 3} weitere</span>}
              </div>
              {/* iPhone: Punkte */}
              <div className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                {list.slice(0, 4).map((o) => (
                  <span key={o.key} className="size-1.5 rounded-full" style={{ backgroundColor: colorOf(o) }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
