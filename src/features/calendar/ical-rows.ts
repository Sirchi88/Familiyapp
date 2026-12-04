import { addDays, parseRule } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";
import { utcToZoned, zonedToUtc } from "@/lib/timezone";
import type { IcalDateValue, IcalEvent } from "@/lib/ical";
import { seriesUntil } from "./occurrences";

export interface IcalRowOptions {
  familyId: string;
  timezone: string;
  categoryId: string | null;
  userId: string;
  /** Kalender-Abo, zu dem die Termine gehören (sonst einmaliger Import) */
  subscriptionId?: string | null;
  /** Nur Termine, die nach diesem Zeitpunkt enden (Serien immer) */
  notBefore?: Date;
}

/** Normalisiert eine RRULE auf das, was die App darstellen kann – sonst null */
export function normalizeRrule(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const normalized = raw
      .split(";")
      .filter((p) => /^(FREQ|INTERVAL|BYDAY|COUNT|UNTIL)=/.test(p))
      .map((p) => (p.startsWith("UNTIL=") ? p.slice(0, 14) : p))
      .join(";");
    parseRule(normalized);
    return /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$/.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

/** Eindeutige UID je Abo, damit zwei Abos sich nicht gegenseitig überschreiben */
export const subscriptionUid = (subscriptionId: string, uid: string) => `sub:${subscriptionId}:${uid}`.slice(0, 500);

/** Kalendertag eines iCal-Werts in der Zeitzone der Familie */
export function localDate(v: IcalDateValue, timezone: string): string {
  if (!v.time) return v.date;
  const instant = v.utc ? new Date(`${v.date}T${v.time}:00Z`) : zonedToUtc(parsePlainDate(v.date), v.time, v.tzid ?? timezone);
  return formatPlainDate(utcToZoned(instant, timezone).date);
}

/** Wandelt geparste iCal-Termine in Zeilen für calendar_events um */
export function icalToRows(all: IcalEvent[], o: IcalRowOptions) {
  let skipped = 0;
  // Geänderte/abgesagte Einzeltermine einer Serie: beim Serientermin ausnehmen,
  // geänderte Vorkommen als eigene Termine übernehmen
  const overriddenDates = new Map<string, Set<string>>();
  for (const e of all) {
    if (!e.recurrenceId) continue;
    try {
      const set = overriddenDates.get(e.uid) ?? new Set<string>();
      set.add(localDate(e.recurrenceId, o.timezone));
      overriddenDates.set(e.uid, set);
    } catch {
      /* ungültiges Datum: ignorieren */
    }
  }
  const events = all.filter((e) => !e.cancelled);
  const rows = events.flatMap((e) => {
    try {
      const start = parsePlainDate(e.start.date);
      const end = e.end ? parsePlainDate(e.end.date) : null;
      let startsAt: Date;
      let endsAt: Date;
      if (e.allDay) {
        startsAt = zonedToUtc(start, "00:00", o.timezone);
        // DTEND ist bei ganztägigen Terminen exklusiv
        endsAt = zonedToUtc(end && formatPlainDate(end) > e.start.date ? end : addDays(start, 1), "00:00", o.timezone);
      } else {
        const toInstant = (v: NonNullable<typeof e.end>) =>
          v.utc ? new Date(`${v.date}T${v.time}:00Z`) : zonedToUtc(parsePlainDate(v.date), v.time!, v.tzid ?? o.timezone);
        startsAt = toInstant(e.start);
        endsAt = e.end?.time ? toInstant(e.end) : new Date(startsAt.getTime() + 60 * 60_000);
      }
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new Error("Ungültiges Datum");
      const rule = e.recurrenceId ? null : normalizeRrule(e.rrule);
      const exceptions = rule
        ? [...new Set([...(e.exdates ?? []).map((d) => localDate(d, o.timezone)), ...(overriddenDates.get(e.uid) ?? [])])].sort()
        : [];
      const uid = e.recurrenceId ? `${e.uid}#${localDate(e.recurrenceId, o.timezone)}` : e.uid;
      const until = rule ? seriesUntil(rule, e.start.date) : null;
      if (o.notBefore) {
        if (!rule && endsAt < o.notBefore) return [];
        if (rule && until && until < o.notBefore.toISOString().slice(0, 10)) return [];
      }
      return [
        {
          family_id: o.familyId,
          title: e.summary.slice(0, 140) || "Termin",
          description: e.description?.slice(0, 4000) ?? null,
          location: e.location?.slice(0, 200) ?? null,
          starts_at: startsAt.toISOString(),
          ends_at: (endsAt < startsAt ? startsAt : endsAt).toISOString(),
          all_day: e.allDay,
          category_id: o.categoryId,
          recurrence_rule: rule,
          recurrence_until: until,
          recurrence_exceptions: exceptions,
          source: "ical" as const,
          external_uid: o.subscriptionId ? subscriptionUid(o.subscriptionId, uid) : uid.slice(0, 500),
          subscription_id: o.subscriptionId ?? null,
          created_by: o.userId,
        },
      ];
    } catch {
      skipped += 1;
      return [];
    }
  });
  // Doppelte UIDs innerhalb einer Datei zusammenführen
  const unique = [...new Map(rows.map((r) => [r.external_uid, r])).values()];
  return { rows: unique, skipped };
}
