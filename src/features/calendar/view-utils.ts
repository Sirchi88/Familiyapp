import { addDays, weekdayIndex } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate, type PlainDate } from "@/lib/dates";

export type CalendarView = "monat" | "woche" | "tag";

export function viewRange(view: CalendarView, date: PlainDate): { from: PlainDate; to: PlainDate } {
  if (view === "tag") return { from: date, to: date };
  if (view === "woche") {
    const from = addDays(date, -weekdayIndex(date));
    return { from, to: addDays(from, 6) };
  }
  const first = { year: date.year, month: date.month, day: 1 };
  const from = addDays(first, -weekdayIndex(first));
  return { from, to: addDays(from, 41) };
}

export function shiftDate(view: CalendarView, date: PlainDate, dir: -1 | 1): PlainDate {
  if (view === "tag") return addDays(date, dir);
  if (view === "woche") return addDays(date, 7 * dir);
  const total = date.month - 1 + dir;
  const year = date.year + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(date.day, dim) };
}

const fmt = (opts: Intl.DateTimeFormatOptions, d: PlainDate) =>
  new Intl.DateTimeFormat("de-DE", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(d.year, d.month - 1, d.day)));

export function viewTitle(view: CalendarView, date: PlainDate) {
  if (view === "monat") return fmt({ month: "long", year: "numeric" }, date);
  if (view === "tag") return fmt({ weekday: "long", day: "numeric", month: "long" }, date);
  const { from, to } = viewRange("woche", date);
  const kw = isoWeek(date);
  return from.month === to.month
    ? `${from.day}.–${fmt({ day: "numeric", month: "long" }, to)} · KW ${kw}`
    : `${fmt({ day: "numeric", month: "short" }, from)} – ${fmt({ day: "numeric", month: "short" }, to)} · KW ${kw}`;
}

export function isoWeek(d: PlainDate) {
  const date = new Date(Date.UTC(d.year, d.month - 1, d.day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

export function dayLabel(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  return fmt(opts, parsePlainDate(key));
}

export function eachDay(from: PlainDate, to: PlainDate): string[] {
  const out: string[] = [];
  for (let d = from; formatPlainDate(d) <= formatPlainDate(to); d = addDays(d, 1)) out.push(formatPlainDate(d));
  return out;
}

export function parseView(value: unknown): CalendarView {
  return value === "woche" || value === "tag" ? value : "monat";
}
