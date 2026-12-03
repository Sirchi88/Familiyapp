import { addDays } from "./recurrence";
import { formatPlainDate, type PlainDate } from "./dates";

/**
 * Gesetzliche Feiertage in Deutschland je Bundesland – vollständig lokal berechnet
 * (Osterformel nach Gauß/Meeus). Regional nur teilweise geltende Feiertage
 * (z. B. Mariä Himmelfahrt in Bayern, Fronleichnam in Teilen Sachsens/Thüringens,
 * Augsburger Friedensfest) sind als `partial` gekennzeichnet.
 */

export const STATES = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hessen",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
} as const;

export type StateCode = keyof typeof STATES;

export interface Holiday {
  date: string; // YYYY-MM-DD
  name: string;
  /** Gilt nur in Teilen des Bundeslands */
  partial?: string;
}

export function easterSunday(year: number): PlainDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/** Buß- und Bettag: Mittwoch vor dem 23. November */
function repentanceDay(year: number): PlainDate {
  let d: PlainDate = { year, month: 11, day: 22 };
  while (new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() !== 3) d = addDays(d, -1);
  return d;
}

export function publicHolidays(year: number, state: StateCode): Holiday[] {
  const easter = easterSunday(year);
  const e = (offset: number) => formatPlainDate(addDays(easter, offset));
  const fixed = (m: number, d: number) => formatPlainDate({ year, month: m, day: d });
  const has = (...states: StateCode[]) => states.includes(state);

  const list: Holiday[] = [
    { date: fixed(1, 1), name: "Neujahr" },
    { date: e(-2), name: "Karfreitag" },
    { date: e(1), name: "Ostermontag" },
    { date: fixed(5, 1), name: "Tag der Arbeit" },
    { date: e(39), name: "Christi Himmelfahrt" },
    { date: e(50), name: "Pfingstmontag" },
    { date: fixed(10, 3), name: "Tag der Deutschen Einheit" },
    { date: fixed(12, 25), name: "1. Weihnachtsfeiertag" },
    { date: fixed(12, 26), name: "2. Weihnachtsfeiertag" },
  ];

  if (has("BW", "BY", "ST")) list.push({ date: fixed(1, 6), name: "Heilige Drei Könige" });
  if (has("BE") && year >= 2019) list.push({ date: fixed(3, 8), name: "Internationaler Frauentag" });
  if (has("MV") && year >= 2023) list.push({ date: fixed(3, 8), name: "Internationaler Frauentag" });
  if (has("BB")) {
    list.push({ date: e(0), name: "Ostersonntag" }, { date: e(49), name: "Pfingstsonntag" });
  }
  if (has("BW", "BY", "HE", "NW", "RP", "SL")) list.push({ date: e(60), name: "Fronleichnam" });
  if (has("SN", "TH")) list.push({ date: e(60), name: "Fronleichnam", partial: "nur in einzelnen Gemeinden" });
  if (has("BY")) list.push({ date: fixed(8, 8), name: "Augsburger Friedensfest", partial: "nur Stadt Augsburg" });
  if (has("SL")) list.push({ date: fixed(8, 15), name: "Mariä Himmelfahrt" });
  if (has("BY")) list.push({ date: fixed(8, 15), name: "Mariä Himmelfahrt", partial: "nur Gemeinden mit überwiegend katholischer Bevölkerung" });
  if (has("TH") && year >= 2019) list.push({ date: fixed(9, 20), name: "Weltkindertag" });
  if (has("BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH")) list.push({ date: fixed(10, 31), name: "Reformationstag" });
  if (year === 2017) list.push({ date: fixed(10, 31), name: "Reformationstag (500 Jahre)" });
  if (has("BW", "BY", "NW", "RP", "SL")) list.push({ date: fixed(11, 1), name: "Allerheiligen" });
  if (has("SN")) list.push({ date: formatPlainDate(repentanceDay(year)), name: "Buß- und Bettag" });

  // Doppelte Einträge (z. B. Reformationstag 2017) bereinigen
  const seen = new Set<string>();
  return list
    .filter((h) => (seen.has(h.date + h.name) ? false : (seen.add(h.date + h.name), true)))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function holidaysInRange(from: PlainDate, to: PlainDate, state: StateCode): Holiday[] {
  const a = formatPlainDate(from);
  const b = formatPlainDate(to);
  const out: Holiday[] = [];
  for (let y = from.year; y <= to.year; y++) {
    out.push(...publicHolidays(y, state).filter((h) => h.date >= a && h.date <= b));
  }
  return out;
}
