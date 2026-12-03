import type { PlainDate } from "./dates";
import { formatPlainDate } from "./dates";

/**
 * Zeitzonen-Umrechnung ohne externe Bibliothek (Intl-basiert).
 * Wanduhrzeit in einer IANA-Zeitzone ↔ absoluter Zeitpunkt.
 */

function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** Wanduhrzeit (Datum + "HH:MM") in `timeZone` → Date (UTC). */
export function zonedToUtc(date: PlainDate, time: string, timeZone: string): Date {
  const [h, m] = time.split(":").map(Number);
  const naive = Date.UTC(date.year, date.month - 1, date.day, h, m);
  // Zwei Iterationen lösen auch Zeitumstellungen korrekt auf
  let ts = naive - offsetMinutes(new Date(naive), timeZone) * 60_000;
  ts = naive - offsetMinutes(new Date(ts), timeZone) * 60_000;
  return new Date(ts);
}

/** Absoluter Zeitpunkt → Wanduhrzeit in `timeZone`. */
export function utcToZoned(instant: Date | string, timeZone: string): { date: PlainDate; time: string; minutes: number } {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const hour = get("hour");
  const minute = get("minute");
  return {
    date: { year: get("year"), month: get("month"), day: get("day") },
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    minutes: hour * 60 + minute,
  };
}

export function plainKey(d: PlainDate) {
  return formatPlainDate(d);
}
