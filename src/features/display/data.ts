import "server-only";

import { createAnonClient } from "@/lib/supabase/anon";
import { addDays } from "@/lib/recurrence";
import { formatPlainDate, upcomingBirthdays } from "@/lib/dates";
import { utcToZoned, zonedToUtc } from "@/lib/timezone";
import { fetchForecast, type WeatherForecast } from "@/lib/weather/open-meteo";
import { expandEvents, occurrencesOnDay, type EventRecord, type Occurrence } from "@/features/calendar/occurrences";
import { SLOT_LABELS, type MealSlot } from "@/features/meals/schemas";
import { isShareTokenShape } from "@/features/connections/tokens";

interface RawDisplay {
  family: { name: string; timezone: string; latitude: number | null; longitude: number | null; location: string | null };
  members: { id: string; name: string; color: string; birthday: string | null; role: string }[];
  categories: { id: string; key: string | null; name: string; color: string }[];
  events: EventRecord[];
  meals: { date: string; slot: MealSlot; title: string }[];
  shopping: string[];
  tasks: { title: string; due_date: string; member_ids: string[] }[];
}

export interface DisplayEvent {
  key: string;
  title: string;
  time: string;
  location: string | null;
  color: string;
  members: { name: string; color: string }[];
}

export interface DisplayModel {
  familyName: string;
  timezone: string;
  today: string;
  location: string | null;
  weather: WeatherForecast | null;
  todayEvents: DisplayEvent[];
  tomorrowEvents: DisplayEvent[];
  waste: { title: string; when: "Heute" | "Morgen"; color: string }[];
  meals: { slot: string; title: string }[];
  tasks: { title: string; overdue: boolean; members: string[] }[];
  shopping: { count: number; items: string[] };
  birthdays: { name: string; daysUntil: number; turnsAge: number }[];
}

const DEFAULT_COLOR = "#64748b";

async function fetchRaw(token: string, today: string, tz: string) {
  const supabase = createAnonClient();
  const day = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)), day: Number(today.slice(8, 10)) };
  const { data, error } = await supabase.rpc("display_data", {
    p_token: token,
    p_from: zonedToUtc(addDays(day, -1), "00:00", tz).toISOString(),
    p_to: zonedToUtc(addDays(day, 3), "00:00", tz).toISOString(),
    p_today: today,
  });
  if (error) throw error;
  return data as unknown as RawDisplay | null;
}

/** Lädt die Daten fürs Wanddisplay. null = Link ungültig oder widerrufen. */
export async function loadDisplay(token: string, now = new Date()): Promise<DisplayModel | null> {
  if (!isShareTokenShape(token)) return null;
  // Erst mit der Standard-Zeitzone; passt die Zeitzone der Familie nicht, neu laden
  let tz = "Europe/Berlin";
  let today = formatPlainDate(utcToZoned(now, tz).date);
  let raw = await fetchRaw(token, today, tz);
  if (!raw) return null;
  if (raw.family.timezone !== tz) {
    tz = raw.family.timezone;
    const actual = formatPlainDate(utcToZoned(now, tz).date);
    if (actual !== today) {
      today = actual;
      raw = await fetchRaw(token, today, tz);
      if (!raw) return null;
    }
  }

  const todayDate = utcToZoned(now, tz).date;
  const tomorrowDate = addDays(todayDate, 1);
  const occurrences = expandEvents(raw.events, todayDate, addDays(todayDate, 2), tz);
  const categories = new Map(raw.categories.map((c) => [c.id, c]));
  const members = new Map(raw.members.map((m) => [m.id, m]));
  const isWaste = (o: Occurrence) => Boolean(o.categoryId && categories.get(o.categoryId)?.key === "waste");

  const toDisplay = (o: Occurrence): DisplayEvent => {
    const ms = o.memberIds.map((id) => members.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m));
    return {
      key: o.key,
      title: o.title,
      time: o.allDay ? "Ganztägig" : `${o.startTime}–${o.endTime}`,
      location: o.location,
      color: o.color ?? (o.categoryId ? categories.get(o.categoryId)?.color : undefined) ?? ms[0]?.color ?? DEFAULT_COLOR,
      members: ms.map((m) => ({ name: m.name, color: m.color })),
    };
  };
  const sortDay = (list: Occurrence[]) => [...list].sort((a, b) => (a.allDay === b.allDay ? a.startTime.localeCompare(b.startTime) : a.allDay ? -1 : 1));

  const todayOcc = occurrencesOnDay(occurrences, today);
  const tomorrowOcc = occurrencesOnDay(occurrences, formatPlainDate(tomorrowDate));

  let weather: WeatherForecast | null = null;
  if (raw.family.latitude !== null && raw.family.longitude !== null) {
    try {
      weather = await fetchForecast(raw.family.latitude, raw.family.longitude, tz);
    } catch {
      weather = null;
    }
  }

  const slotOrder: Record<string, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 };
  return {
    familyName: raw.family.name,
    timezone: tz,
    today,
    location: raw.family.location,
    weather,
    todayEvents: sortDay(todayOcc.filter((o) => !isWaste(o))).map(toDisplay),
    tomorrowEvents: sortDay(tomorrowOcc.filter((o) => !isWaste(o))).map(toDisplay),
    waste: [
      ...todayOcc.filter(isWaste).map((o) => ({ title: o.title, when: "Heute" as const, color: toDisplay(o).color })),
      ...tomorrowOcc.filter(isWaste).map((o) => ({ title: o.title, when: "Morgen" as const, color: toDisplay(o).color })),
    ],
    meals: raw.meals
      .filter((m) => m.date === today)
      .sort((a, b) => (slotOrder[a.slot] ?? 9) - (slotOrder[b.slot] ?? 9))
      .map((m) => ({ slot: SLOT_LABELS[m.slot] ?? m.slot, title: m.title })),
    tasks: raw.tasks.slice(0, 8).map((t) => ({
      title: t.title,
      overdue: t.due_date < today,
      members: t.member_ids.map((id) => members.get(id)?.name).filter((n): n is string => Boolean(n)),
    })),
    shopping: { count: raw.shopping.length, items: raw.shopping.slice(0, 6) },
    birthdays: upcomingBirthdays(
      raw.members.filter((m) => m.role !== "caregiver"),
      (m) => m.birthday,
      todayDate,
      14,
    ).map((b) => ({ name: b.item.name, daysUntil: b.daysUntil, turnsAge: b.turnsAge })),
  };
}
