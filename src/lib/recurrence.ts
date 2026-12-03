import { daysBetween, formatPlainDate, parsePlainDate, type PlainDate } from "./dates";

/**
 * Wiederholungsregeln – Teilmenge von RFC 5545 (RRULE):
 * FREQ=DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL, BYDAY (z. B. MO,WE oder 2MO/-1FR bei MONTHLY),
 * COUNT, UNTIL (YYYYMMDD). Berechnet wird auf Kalendertagen, die Uhrzeit bleibt in
 * Ortszeit konstant (auch über die Zeitumstellung hinweg).
 */

export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface ByDay {
  day: Weekday;
  /** Nur MONTHLY: 1–4 = n-ter, -1 = letzter Wochentag im Monat */
  ordinal?: number;
}

export interface RecurrenceRule {
  freq: Frequency;
  interval: number;
  byDay?: ByDay[];
  count?: number;
  until?: PlainDate;
}

export function parseRule(value: string): RecurrenceRule {
  const parts = Object.fromEntries(
    value.split(";").map((p) => {
      const [k, v] = p.split("=");
      return [k.toUpperCase(), v];
    }),
  );
  const freq = parts.FREQ as Frequency;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) throw new Error(`Ungültige Wiederholung: ${value}`);
  const interval = parts.INTERVAL ? Number(parts.INTERVAL) : 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 365) throw new Error("Ungültiges Intervall");

  const rule: RecurrenceRule = { freq, interval };
  if (parts.BYDAY) {
    rule.byDay = parts.BYDAY.split(",").map((token: string) => {
      const m = /^([+-]?\d)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(token);
      if (!m) throw new Error(`Ungültiger Wochentag: ${token}`);
      return m[1] ? { day: m[2] as Weekday, ordinal: Number(m[1]) } : { day: m[2] as Weekday };
    });
  }
  if (parts.COUNT) rule.count = Math.max(1, Math.min(1000, Number(parts.COUNT)));
  if (parts.UNTIL) {
    const u = parts.UNTIL.slice(0, 8);
    rule.until = { year: Number(u.slice(0, 4)), month: Number(u.slice(4, 6)), day: Number(u.slice(6, 8)) };
  }
  return rule;
}

export function serializeRule(rule: RecurrenceRule): string {
  const parts = [`FREQ=${rule.freq}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.byDay?.length) parts.push(`BYDAY=${rule.byDay.map((d) => `${d.ordinal ?? ""}${d.day}`).join(",")}`);
  if (rule.count) parts.push(`COUNT=${rule.count}`);
  if (rule.until) parts.push(`UNTIL=${formatPlainDate(rule.until).replaceAll("-", "")}`);
  return parts.join(";");
}

// --- Datumsarithmetik --------------------------------------------------------

const utc = (d: PlainDate) => Date.UTC(d.year, d.month - 1, d.day);
const fromUtc = (ms: number): PlainDate => {
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};
export const addDays = (d: PlainDate, n: number) => fromUtc(utc(d) + n * 86_400_000);
/** 0 = Montag … 6 = Sonntag */
export const weekdayIndex = (d: PlainDate) => (new Date(utc(d)).getUTCDay() + 6) % 7;
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const comparePlain = (a: PlainDate, b: PlainDate) => utc(a) - utc(b);

function nthWeekdayOfMonth(year: number, month: number, weekday: number, ordinal: number): PlainDate | null {
  if (ordinal > 0) {
    const first = weekdayIndex({ year, month, day: 1 });
    const day = 1 + ((weekday - first + 7) % 7) + (ordinal - 1) * 7;
    return day <= daysInMonth(year, month) ? { year, month, day } : null;
  }
  const lastDay = daysInMonth(year, month);
  const last = weekdayIndex({ year, month, day: lastDay });
  const day = lastDay - ((last - weekday + 7) % 7) + (ordinal + 1) * 7;
  return day >= 1 ? { year, month, day } : null;
}

/**
 * Alle Vorkommen (als Kalendertage) einer Serie mit Start `start`, die im
 * Bereich [from, to] liegen. COUNT wird ab Serienbeginn gezählt.
 */
export function expandRule(rule: RecurrenceRule, start: PlainDate, from: PlainDate, to: PlainDate, limit = 2000): PlainDate[] {
  const result: PlainDate[] = [];
  let emitted = 0;
  const end = rule.until && comparePlain(rule.until, to) < 0 ? rule.until : to;

  const emit = (d: PlainDate): boolean => {
    if (comparePlain(d, start) < 0) return true;
    if (comparePlain(d, end) > 0) return false;
    emitted += 1;
    if (rule.count && emitted > rule.count) return false;
    if (comparePlain(d, from) >= 0) result.push(d);
    return result.length < limit;
  };

  if (rule.freq === "DAILY") {
    for (let d = start; ; d = addDays(d, rule.interval)) if (!emit(d)) break;
  } else if (rule.freq === "WEEKLY") {
    const days = rule.byDay?.length ? rule.byDay.map((b) => WEEKDAYS.indexOf(b.day)).sort() : [weekdayIndex(start)];
    let weekStart = addDays(start, -weekdayIndex(start));
    outer: for (;;) {
      for (const wd of days) if (!emit(addDays(weekStart, wd))) break outer;
      weekStart = addDays(weekStart, 7 * rule.interval);
    }
  } else if (rule.freq === "MONTHLY") {
    for (let i = 0; ; i += rule.interval) {
      const total = start.month - 1 + i;
      const year = start.year + Math.floor(total / 12);
      const month = (total % 12) + 1;
      if (comparePlain({ year, month, day: 1 }, end) > 0) break;
      let candidates: PlainDate[];
      if (rule.byDay?.length) {
        candidates = rule.byDay
          .map((b) => nthWeekdayOfMonth(year, month, WEEKDAYS.indexOf(b.day), b.ordinal ?? 1))
          .filter((d): d is PlainDate => d !== null)
          .sort(comparePlain);
      } else {
        candidates = start.day <= daysInMonth(year, month) ? [{ year, month, day: start.day }] : [];
      }
      let stop = false;
      for (const c of candidates) if (!emit(c)) { stop = true; break; }
      if (stop) break;
    }
  } else {
    for (let year = start.year; ; year += rule.interval) {
      if (year > end.year) break;
      const valid = start.day <= daysInMonth(year, start.month);
      if (valid && !emit({ year, month: start.month, day: start.day })) break;
    }
  }
  return result;
}

/** Nächstes Vorkommen strikt nach `after` (z. B. für wiederkehrende Aufgaben). */
export function nextOccurrence(rule: RecurrenceRule, start: PlainDate, after: PlainDate): PlainDate | null {
  const from = addDays(after, 1);
  const res = expandRule(rule, start, from, addDays(from, 366 * 5), 1);
  return res[0] ?? null;
}

// --- Darstellung ---------------------------------------------------------------

const DAY_NAMES: Record<Weekday, string> = { MO: "Montag", TU: "Dienstag", WE: "Mittwoch", TH: "Donnerstag", FR: "Freitag", SA: "Samstag", SU: "Sonntag" };
const DAY_SHORT: Record<Weekday, string> = { MO: "Mo", TU: "Di", WE: "Mi", TH: "Do", FR: "Fr", SA: "Sa", SU: "So" };
const ORDINALS: Record<string, string> = { "1": "ersten", "2": "zweiten", "3": "dritten", "4": "vierten", "-1": "letzten" };

export function describeRule(rule: RecurrenceRule): string {
  const n = rule.interval;
  let text: string;
  switch (rule.freq) {
    case "DAILY":
      text = n === 1 ? "Täglich" : `Alle ${n} Tage`;
      break;
    case "WEEKLY": {
      const days = rule.byDay?.map((d) => DAY_SHORT[d.day]).join(", ");
      text = (n === 1 ? "Wöchentlich" : `Alle ${n} Wochen`) + (days ? ` am ${days}` : "");
      break;
    }
    case "MONTHLY": {
      const b = rule.byDay?.[0];
      text = (n === 1 ? "Monatlich" : `Alle ${n} Monate`) + (b ? ` am ${ORDINALS[String(b.ordinal ?? 1)]} ${DAY_NAMES[b.day]}` : "");
      break;
    }
    case "YEARLY":
      text = n === 1 ? "Jährlich" : `Alle ${n} Jahre`;
  }
  if (rule.count) text += `, ${rule.count}×`;
  if (rule.until) text += `, bis ${rule.until.day}.${rule.until.month}.${rule.until.year}`;
  return text;
}

export { daysBetween, parsePlainDate, formatPlainDate };
