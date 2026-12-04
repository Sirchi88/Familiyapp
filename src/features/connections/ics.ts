import { formatPlainDate } from "@/lib/dates";
import { utcToZoned } from "@/lib/timezone";
import type { EventRecord } from "@/features/calendar/occurrences";

export type FeedEvent = EventRecord & { subscription_id?: string | null };

/** Text für iCal maskieren (RFC 5545, 3.3.11) */
export function icsEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen nach 75 Bytes falten (RFC 5545, 3.1) – ohne UTF-8-Zeichen zu zerteilen */
export function foldLine(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // Folgezeilen beginnen mit Leerzeichen
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (d: string) => d.replaceAll("-", "");
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function localStamp(iso: string, tz: string) {
  const z = utcToZoned(iso, tz);
  return `${compactDate(formatPlainDate(z.date))}T${z.time.replace(":", "")}00`;
}

/** RRULE der App (UNTIL als Datum) für zeitgebundene Termine RFC-konform machen */
export function exportRule(rule: string, allDay: boolean) {
  if (allDay) return rule;
  return rule.replace(/UNTIL=(\d{8})(?![T\d])/, "UNTIL=$1T235959Z");
}

/**
 * Baut einen iCal-Feed aus den Terminen der Familie. Serien werden als RRULE
 * mit EXDATE exportiert, einzeln geänderte Vorkommen als eigene Termine.
 * Termine aus abonnierten Fremdkalendern werden nicht erneut exportiert.
 */
export function buildIcs({ name, timezone, events, now = new Date() }: { name: string; timezone: string; events: FeedEvent[]; now?: Date }) {
  const own = events.filter((e) => !e.subscription_id);
  const overrides = new Map<string, string[]>();
  for (const e of own) {
    if (e.recurrence_parent_id && e.recurrence_date) {
      overrides.set(e.recurrence_parent_id, [...(overrides.get(e.recurrence_parent_id) ?? []), e.recurrence_date]);
    }
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Family Hub//Kalender//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(name)}`,
    `X-WR-TIMEZONE:${timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  const stamp = utcStamp(now);

  for (const e of own) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@family-hub`, `DTSTAMP:${stamp}`);
    if (e.all_day) {
      const start = formatPlainDate(utcToZoned(e.starts_at, timezone).date);
      let end = formatPlainDate(utcToZoned(e.ends_at, timezone).date);
      if (end <= start) end = start; // sollte nicht vorkommen; DTEND dann weglassen
      lines.push(`DTSTART;VALUE=DATE:${compactDate(start)}`);
      if (end > start) lines.push(`DTEND;VALUE=DATE:${compactDate(end)}`);
    } else {
      lines.push(`DTSTART;TZID=${timezone}:${localStamp(e.starts_at, timezone)}`, `DTEND;TZID=${timezone}:${localStamp(e.ends_at, timezone)}`);
    }
    if (e.recurrence_rule && !e.recurrence_parent_id) {
      lines.push(`RRULE:${exportRule(e.recurrence_rule, e.all_day)}`);
      const startTime = e.all_day ? null : localStamp(e.starts_at, timezone).slice(8);
      const excluded = [...new Set([...(e.recurrence_exceptions ?? []), ...(overrides.get(e.id) ?? [])])].sort();
      for (const d of excluded) {
        lines.push(e.all_day ? `EXDATE;VALUE=DATE:${compactDate(d)}` : `EXDATE;TZID=${timezone}:${compactDate(d)}${startTime}`);
      }
    }
    lines.push(`SUMMARY:${icsEscape(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
