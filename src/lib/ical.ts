/**
 * Minimaler, robuster iCalendar-Parser (RFC 5545) für den Import von
 * Abfuhrkalendern, Schul- und Vereinsterminen. Unterstützt VEVENT mit
 * DTSTART/DTEND (Datum oder Datum-Zeit, UTC oder TZID), SUMMARY, DESCRIPTION,
 * LOCATION, UID und RRULE. Zeilenfaltung und Escapes werden aufgelöst.
 */

export interface IcalDateValue {
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM (nur bei Datum-Zeit)
  utc?: boolean;
  tzid?: string;
}

export interface IcalEvent {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  start: IcalDateValue;
  end?: IcalDateValue;
  allDay: boolean;
  rrule?: string;
}

function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function unescape(value: string) {
  return value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\;/g, ";").replace(/\\\\/g, "\\").trim();
}

function parseDateValue(value: string, params: Record<string, string>): IcalDateValue | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || params.VALUE === "DATE") return { date };
  return { date, time: `${m[4]}:${m[5]}`, utc: m[7] === "Z", tzid: params.TZID };
}

/** Simple FNV-1a-Prüfsumme als Ersatz-UID für Einträge ohne UID. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

export function parseIcal(text: string): IcalEvent[] {
  const lines = unfold(text).split("\n");
  const events: IcalEvent[] = [];
  let current: Record<string, { value: string; params: Record<string, string> }> | null = null;

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (current?.DTSTART && current.SUMMARY) {
        const start = parseDateValue(current.DTSTART.value, current.DTSTART.params);
        if (start) {
          const end = current.DTEND ? parseDateValue(current.DTEND.value, current.DTEND.params) ?? undefined : undefined;
          const summary = unescape(current.SUMMARY.value);
          events.push({
            uid: current.UID?.value.trim() || `gen-${hash(summary + current.DTSTART.value)}`,
            summary,
            description: current.DESCRIPTION ? unescape(current.DESCRIPTION.value) || undefined : undefined,
            location: current.LOCATION ? unescape(current.LOCATION.value) || undefined : undefined,
            start,
            end,
            allDay: !start.time,
            rrule: current.RRULE?.value.trim(),
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [nameWithParams, value] = [line.slice(0, colon), line.slice(colon + 1)];
    const [name, ...paramParts] = nameWithParams.split(";");
    const params = Object.fromEntries(
      paramParts.map((p) => {
        const [k, v = ""] = p.split("=");
        return [k.toUpperCase(), v.replace(/^"|"$/g, "")];
      }),
    );
    current[name.toUpperCase()] = { value, params };
  }
  return events;
}
