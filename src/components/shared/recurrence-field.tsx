"use client";

import { useMemo, useState } from "react";
import { Input, Select } from "@/components/ui/input";
import { WEEKDAYS, describeRule, parseRule, serializeRule, weekdayIndex, type Frequency, type RecurrenceRule, type Weekday } from "@/lib/recurrence";
import { parsePlainDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const SHORT: Record<Weekday, string> = { MO: "Mo", TU: "Di", WE: "Mi", TH: "Do", FR: "Fr", SA: "Sa", SU: "So" };
const ORD = ["ersten", "zweiten", "dritten", "vierten"];
const LONG: Record<Weekday, string> = { MO: "Montag", TU: "Dienstag", WE: "Mittwoch", TH: "Donnerstag", FR: "Freitag", SA: "Samstag", SU: "Sonntag" };

type Preset = "none" | "daily" | "weekly" | "biweekly" | "monthly" | "monthly-nth" | "yearly" | "custom";

function presetOf(rule: string | null, startDate: string): Preset {
  if (!rule) return "none";
  const r = parseRule(rule);
  if (r.count || r.until) return "custom";
  const wd = WEEKDAYS[weekdayIndex(parsePlainDate(startDate))];
  if (r.freq === "DAILY" && r.interval === 1 && !r.byDay) return "daily";
  if (r.freq === "WEEKLY" && (!r.byDay || (r.byDay.length === 1 && r.byDay[0].day === wd))) return r.interval === 1 ? "weekly" : r.interval === 2 ? "biweekly" : "custom";
  if (r.freq === "MONTHLY" && r.interval === 1) return r.byDay ? "monthly-nth" : "monthly";
  if (r.freq === "YEARLY" && r.interval === 1) return "yearly";
  return "custom";
}

/**
 * Auswahl der Wiederholung mit gängigen Vorgaben und benutzerdefinierter Regel
 * (Intervall, Wochentage, Ende nach Datum oder Anzahl).
 */
export function RecurrenceField({
  id,
  value,
  onChange,
  startDate,
}: {
  id: string;
  value: string | null;
  onChange: (rule: string | null) => void;
  startDate: string;
}) {
  const start = parsePlainDate(startDate);
  const wd = WEEKDAYS[weekdayIndex(start)];
  const nth = Math.min(Math.ceil(start.day / 7), 4);
  const [preset, setPreset] = useState<Preset>(() => presetOf(value, startDate));
  const custom: RecurrenceRule = useMemo(
    () => (value ? parseRule(value) : { freq: "WEEKLY", interval: 1, byDay: [{ day: wd }] }),
    [value, wd],
  );

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const map: Record<Exclude<Preset, "custom">, string | null> = {
      none: null,
      daily: "FREQ=DAILY",
      weekly: `FREQ=WEEKLY;BYDAY=${wd}`,
      biweekly: `FREQ=WEEKLY;INTERVAL=2;BYDAY=${wd}`,
      monthly: "FREQ=MONTHLY",
      "monthly-nth": `FREQ=MONTHLY;BYDAY=${nth}${wd}`,
      yearly: "FREQ=YEARLY",
    };
    onChange(p === "custom" ? serializeRule(custom) : map[p]);
  };

  const update = (patch: Partial<RecurrenceRule>) => onChange(serializeRule({ ...custom, ...patch }));
  const endMode = custom.count ? "count" : custom.until ? "until" : "never";

  return (
    <div className="grid gap-3">
      <Select id={id} value={preset} onChange={(e) => applyPreset(e.target.value as Preset)}>
        <option value="none">Keine Wiederholung</option>
        <option value="daily">Täglich</option>
        <option value="weekly">Jede Woche am {LONG[wd]}</option>
        <option value="biweekly">Alle 2 Wochen am {LONG[wd]}</option>
        <option value="monthly">Monatlich am {start.day}.</option>
        <option value="monthly-nth">
          Monatlich am {ORD[nth - 1]} {LONG[wd]}
        </option>
        <option value="yearly">Jährlich</option>
        <option value="custom">Benutzerdefiniert …</option>
      </Select>

      {preset === "custom" && (
        <div className="grid gap-3 rounded-lg bg-surface-2/60 p-3">
          <div className="flex items-center gap-2 text-sm">
            <span>Alle</span>
            <Input
              type="number"
              min={1}
              max={99}
              value={custom.interval}
              onChange={(e) => update({ interval: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })}
              className="h-10 w-20"
              aria-label="Intervall"
            />
            <Select
              value={custom.freq}
              onChange={(e) => {
                const freq = e.target.value as Frequency;
                update({ freq, byDay: freq === "WEEKLY" ? [{ day: wd }] : undefined });
              }}
              className="h-10"
              aria-label="Einheit"
            >
              <option value="DAILY">Tage</option>
              <option value="WEEKLY">Wochen</option>
              <option value="MONTHLY">Monate</option>
              <option value="YEARLY">Jahre</option>
            </Select>
          </div>

          {custom.freq === "WEEKLY" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Wochentage">
              {WEEKDAYS.map((d) => {
                const active = custom.byDay?.some((b) => b.day === d) ?? false;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next = active ? (custom.byDay ?? []).filter((b) => b.day !== d) : [...(custom.byDay ?? []), { day: d }];
                      update({ byDay: next.length ? next : [{ day: wd }] });
                    }}
                    className={cn(
                      "size-10 rounded-full text-sm font-medium",
                      active ? "bg-accent-calendar text-white" : "bg-surface text-fg-muted ring-1 ring-border",
                    )}
                  >
                    {SHORT[d]}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Endet</span>
            <Select
              value={endMode}
              onChange={(e) => {
                const mode = e.target.value;
                if (mode === "never") update({ count: undefined, until: undefined });
                if (mode === "count") update({ count: 10, until: undefined });
                if (mode === "until") update({ count: undefined, until: { ...start, year: start.year + 1 } });
              }}
              className="h-10"
              aria-label="Ende der Wiederholung"
            >
              <option value="never">nie</option>
              <option value="count">nach Anzahl</option>
              <option value="until">am Datum</option>
            </Select>
            {endMode === "count" && (
              <Input
                type="number"
                min={1}
                max={500}
                value={custom.count}
                onChange={(e) => update({ count: Math.max(1, Math.min(500, Number(e.target.value) || 1)) })}
                className="h-10 w-24"
                aria-label="Anzahl"
              />
            )}
            {endMode === "until" && custom.until && (
              <Input
                type="date"
                value={`${custom.until.year}-${String(custom.until.month).padStart(2, "0")}-${String(custom.until.day).padStart(2, "0")}`}
                min={startDate}
                onChange={(e) => e.target.value && update({ until: parsePlainDate(e.target.value) })}
                className="h-10 w-44"
                aria-label="Enddatum"
              />
            )}
          </div>
          <p className="text-[13px] text-fg-muted">{describeRule(custom)}</p>
        </div>
      )}
    </div>
  );
}
