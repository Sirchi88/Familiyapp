import { addDays, comparePlain, expandRule, parseRule } from "@/lib/recurrence";
import { daysBetween, formatPlainDate, parsePlainDate, type PlainDate } from "@/lib/dates";
import { utcToZoned, zonedToUtc } from "@/lib/timezone";

/** Minimal benötigte Termindaten (entspricht einer Zeile aus calendar_events + Mitglieder). */
export interface EventRecord {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  category_id: string | null;
  color: string | null;
  recurrence_rule: string | null;
  recurrence_exceptions: string[];
  recurrence_parent_id: string | null;
  recurrence_date: string | null;
  dropoff_member_id: string | null;
  pickup_member_id: string | null;
  reminder_minutes: number[];
  source: string;
  member_ids: string[];
}

/** Ein konkretes Vorkommen eines Termins im Kalender (serialisierbar). */
export interface Occurrence {
  key: string;
  eventId: string;
  /** Bei Serien: Tag des Vorkommens innerhalb der Serie */
  occurrenceDate: string | null;
  seriesId: string | null;
  isRecurring: boolean;
  title: string;
  location: string | null;
  allDay: boolean;
  start: string; // ISO
  end: string; // ISO
  startDate: string; // lokales Datum
  endDate: string; // lokales Datum (inklusive)
  startTime: string; // HH:MM lokal
  endTime: string;
  categoryId: string | null;
  color: string | null;
  memberIds: string[];
}

function baseFields(e: EventRecord) {
  return {
    title: e.title,
    location: e.location,
    allDay: e.all_day,
    categoryId: e.category_id,
    color: e.color,
    memberIds: e.member_ids,
  };
}

function single(e: EventRecord, tz: string): Occurrence {
  const s = utcToZoned(e.starts_at, tz);
  const en = utcToZoned(e.ends_at, tz);
  const endDate = e.all_day ? addDays(en.date, -1) : en.minutes === 0 && comparePlain(en.date, s.date) > 0 ? addDays(en.date, -1) : en.date;
  return {
    key: e.recurrence_parent_id ? `${e.recurrence_parent_id}:${e.recurrence_date}` : e.id,
    eventId: e.id,
    occurrenceDate: e.recurrence_date,
    seriesId: e.recurrence_parent_id,
    isRecurring: e.recurrence_parent_id !== null,
    ...baseFields(e),
    start: new Date(e.starts_at).toISOString(),
    end: new Date(e.ends_at).toISOString(),
    startDate: formatPlainDate(s.date),
    endDate: formatPlainDate(comparePlain(endDate, s.date) < 0 ? s.date : endDate),
    startTime: s.time,
    endTime: en.time,
  };
}

/**
 * Wandelt gespeicherte Termine in konkrete Vorkommen im Bereich [from, to] (lokale Tage) um.
 * Serien werden expandiert, Ausnahmen ausgelassen und geänderte Einzeltermine ersetzen
 * das jeweilige Serienvorkommen.
 */
export function expandEvents(events: EventRecord[], from: PlainDate, to: PlainDate, tz: string): Occurrence[] {
  const overridden = new Set(
    events.filter((e) => e.recurrence_parent_id && e.recurrence_date).map((e) => `${e.recurrence_parent_id}:${e.recurrence_date}`),
  );
  const fromKey = formatPlainDate(from);
  const toKey = formatPlainDate(to);
  const inRange = (o: Occurrence) => o.startDate <= toKey && o.endDate >= fromKey;
  const out: Occurrence[] = [];

  for (const e of events) {
    if (!e.recurrence_rule) {
      const o = single(e, tz);
      if (inRange(o)) out.push(o);
      continue;
    }

    let rule;
    try {
      rule = parseRule(e.recurrence_rule);
    } catch {
      const o = single(e, tz);
      if (inRange(o)) out.push(o);
      continue;
    }

    const s = utcToZoned(e.starts_at, tz);
    const en = utcToZoned(e.ends_at, tz);
    const spanDays = daysBetween(s.date, en.date);
    const exceptions = new Set(e.recurrence_exceptions);

    // Auch Vorkommen berücksichtigen, die vor `from` beginnen und hineinragen
    for (const day of expandRule(rule, s.date, addDays(from, -Math.max(spanDays, 0)), to)) {
      const dayKey = formatPlainDate(day);
      if (exceptions.has(dayKey) || overridden.has(`${e.id}:${dayKey}`)) continue;
      const endDay = addDays(day, spanDays);
      const start = e.all_day ? zonedToUtc(day, "00:00", tz) : zonedToUtc(day, s.time, tz);
      const end = e.all_day ? zonedToUtc(endDay, "00:00", tz) : zonedToUtc(endDay, en.time, tz);
      const inclusiveEnd = e.all_day ? addDays(endDay, -1) : endDay;
      const o: Occurrence = {
        key: `${e.id}:${dayKey}`,
        eventId: e.id,
        occurrenceDate: dayKey,
        seriesId: e.id,
        isRecurring: true,
        ...baseFields(e),
        start: start.toISOString(),
        end: end.toISOString(),
        startDate: dayKey,
        endDate: formatPlainDate(comparePlain(inclusiveEnd, day) < 0 ? day : inclusiveEnd),
        startTime: s.time,
        endTime: en.time,
      };
      if (inRange(o)) out.push(o);
    }
  }

  return out.sort((a, b) => (a.allDay === b.allDay ? a.start.localeCompare(b.start) : a.allDay ? -1 : 1));
}

/** Vorkommen, die einen bestimmten lokalen Tag berühren. */
export function occurrencesOnDay(list: Occurrence[], day: string) {
  return list.filter((o) => o.startDate <= day && o.endDate >= day);
}

export interface ConflictCandidate {
  start: string;
  end: string;
  allDay: boolean;
  memberIds: string[];
  /** Eigene Serie/Termin ausschließen */
  excludeEventIds?: string[];
}

/**
 * Terminkonflikte: zeitlich überlappende, nicht ganztägige Termine, an denen
 * mindestens eine der gleichen Personen beteiligt ist.
 */
export function findConflicts(candidate: ConflictCandidate, existing: Occurrence[]): Occurrence[] {
  if (candidate.allDay || candidate.memberIds.length === 0) return [];
  const exclude = new Set(candidate.excludeEventIds ?? []);
  const members = new Set(candidate.memberIds);
  return existing.filter(
    (o) =>
      !o.allDay &&
      !exclude.has(o.eventId) &&
      !(o.seriesId && exclude.has(o.seriesId)) &&
      o.start < candidate.end &&
      o.end > candidate.start &&
      o.memberIds.some((m) => members.has(m)),
  );
}

/** Letzter Tag einer Serie (für recurrence_until) oder null bei endlosen Serien. */
export function seriesUntil(rule: string | null, startDate: string): string | null {
  if (!rule) return null;
  const parsed = parseRule(rule);
  if (parsed.until) return formatPlainDate(parsed.until);
  if (parsed.count) {
    const start = parsePlainDate(startDate);
    const all = expandRule(parsed, start, start, addDays(start, 366 * 50), parsed.count);
    return all.length ? formatPlainDate(all[all.length - 1]) : startDate;
  }
  return null;
}
