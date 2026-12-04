import { z } from "zod";
import { DEFAULT_PREFS, LEAD_OPTIONS, type NotificationPrefs } from "./plan";

interface PrefsRow {
  events: boolean;
  event_lead_minutes: number;
  events_only_mine: boolean;
  waste: boolean;
  waste_time: string;
  morning: boolean;
  morning_time: string;
  deadlines: boolean;
  birthdays: boolean;
  shopping: boolean;
}

const hhmm = (t: string) => t.slice(0, 5);

export function prefsFromRow(row: PrefsRow | null): NotificationPrefs {
  if (!row) return { ...DEFAULT_PREFS };
  return {
    events: row.events,
    eventLeadMinutes: row.event_lead_minutes,
    eventsOnlyMine: row.events_only_mine,
    waste: row.waste,
    wasteTime: hhmm(row.waste_time),
    morning: row.morning,
    morningTime: hhmm(row.morning_time),
    deadlines: row.deadlines,
    birthdays: row.birthdays,
    shopping: row.shopping,
  };
}

export function prefsToRow(p: NotificationPrefs): PrefsRow {
  return {
    events: p.events,
    event_lead_minutes: p.eventLeadMinutes,
    events_only_mine: p.eventsOnlyMine,
    waste: p.waste,
    waste_time: p.wasteTime,
    morning: p.morning,
    morning_time: p.morningTime,
    deadlines: p.deadlines,
    birthdays: p.birthdays,
    shopping: p.shopping,
  };
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit wählen.");

export const prefsSchema = z.object({
  events: z.boolean(),
  eventLeadMinutes: z.number().refine((v) => LEAD_OPTIONS.some((o) => o.value === v), "Ungültige Vorlaufzeit."),
  eventsOnlyMine: z.boolean(),
  waste: z.boolean(),
  wasteTime: time,
  morning: z.boolean(),
  morningTime: time,
  deadlines: z.boolean(),
  birthdays: z.boolean(),
  shopping: z.boolean(),
});
