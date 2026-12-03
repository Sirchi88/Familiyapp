/**
 * Datums-Hilfsfunktionen. Kalenderdaten (YYYY-MM-DD) werden bewusst als
 * reine Datumswerte behandelt, damit keine Zeitzonenverschiebungen entstehen.
 */

export interface PlainDate {
  year: number;
  month: number; // 1–12
  day: number;
}

export function parsePlainDate(value: string): PlainDate {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

export function formatPlainDate(d: PlainDate) {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

/** Heutiges Datum in einer bestimmten Zeitzone. */
export function todayIn(timeZone: string, now = new Date()): PlainDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function hourIn(timeZone: string, now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
}

const toUtc = (d: PlainDate) => Date.UTC(d.year, d.month - 1, d.day);

export function daysBetween(a: PlainDate, b: PlainDate) {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export interface UpcomingBirthday<T> {
  item: T;
  date: PlainDate;
  daysUntil: number;
  turnsAge: number;
}

/**
 * Nächste Geburtstage ab heute (inklusive heute), sortiert.
 * 29. Februar wird in Nicht-Schaltjahren am 28. Februar gefeiert.
 */
export function upcomingBirthdays<T>(
  items: T[],
  getBirthday: (item: T) => string | null,
  today: PlainDate,
  withinDays = 366,
): UpcomingBirthday<T>[] {
  const result: UpcomingBirthday<T>[] = [];
  for (const item of items) {
    const raw = getBirthday(item);
    if (!raw) continue;
    const b = parsePlainDate(raw);
    let year = today.year;
    const occurrence = (y: number): PlainDate =>
      b.month === 2 && b.day === 29 && !isLeapYear(y) ? { year: y, month: 2, day: 28 } : { year: y, month: b.month, day: b.day };
    let next = occurrence(year);
    if (daysBetween(today, next) < 0) {
      year += 1;
      next = occurrence(year);
    }
    const daysUntil = daysBetween(today, next);
    if (daysUntil <= withinDays) {
      result.push({ item, date: next, daysUntil, turnsAge: year - b.year });
    }
  }
  return result.sort((a, b) => a.daysUntil - b.daysUntil);
}

export function greetingFor(hour: number) {
  if (hour < 5) return "Gute Nacht";
  if (hour < 11) return "Guten Morgen";
  if (hour < 17) return "Hallo";
  if (hour < 22) return "Guten Abend";
  return "Gute Nacht";
}

export function formatLongDate(d: PlainDate) {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(toUtc(d)));
}

export function formatShortDate(d: PlainDate) {
  return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(toUtc(d)));
}

export function weekdayShort(value: string) {
  const d = parsePlainDate(value);
  return new Intl.DateTimeFormat("de-DE", { weekday: "short", timeZone: "UTC" }).format(new Date(toUtc(d)));
}

export function relativeDays(days: number) {
  if (days === 0) return "Heute";
  if (days === 1) return "Morgen";
  if (days === 2) return "Übermorgen";
  return `in ${days} Tagen`;
}
