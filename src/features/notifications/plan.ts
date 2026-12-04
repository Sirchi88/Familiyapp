import { addDays } from "@/lib/recurrence";
import { daysBetween, formatPlainDate, parsePlainDate } from "@/lib/dates";
import { utcToZoned } from "@/lib/timezone";
import type { Occurrence } from "@/features/calendar/occurrences";

export interface NotificationPrefs {
  events: boolean;
  eventLeadMinutes: number;
  eventsOnlyMine: boolean;
  waste: boolean;
  wasteTime: string; // HH:MM
  morning: boolean;
  morningTime: string; // HH:MM
  deadlines: boolean;
  birthdays: boolean;
  shopping: boolean;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  events: true,
  eventLeadMinutes: 60,
  eventsOnlyMine: false,
  waste: true,
  wasteTime: "19:00",
  morning: false,
  morningTime: "07:00",
  deadlines: true,
  birthdays: true,
  shopping: false,
};

export const LEAD_OPTIONS = [
  { value: 15, label: "15 Minuten vorher" },
  { value: 30, label: "30 Minuten vorher" },
  { value: 60, label: "1 Stunde vorher" },
  { value: 120, label: "2 Stunden vorher" },
  { value: 1440, label: "1 Tag vorher" },
] as const;

export interface PlanMember {
  id: string;
  name: string;
  /** Darf die Person diese Bereiche sehen? (aus den Berechtigungen) */
  access: { calendar: boolean; documents: boolean; shopping: boolean; household: boolean; meals: boolean };
  prefs: NotificationPrefs;
}

export interface PlanInput {
  now: Date;
  timezone: string;
  /** Personen mit mindestens einem Gerät */
  recipients: PlanMember[];
  /** Alle aktiven Mitglieder (für Geburtstage) */
  family: { id: string; name: string; birthday: string | null }[];
  /** Vorkommen von heute bis übermorgen */
  occurrences: Occurrence[];
  wasteCategoryIds: string[];
  tasks: { title: string; dueDate: string; memberIds: string[] }[];
  meals: { date: string; slot: string; title: string }[];
  documents: { id: string; title: string; kind: string; dueDate: string | null; paid: boolean; dueNote: string | null }[];
  /** Offene Einträge der letzten Stunden */
  shopping: { id: string; name: string; addedBy: string | null }[];
  /** Bereits versendet: "memberId|key" */
  sent: Set<string>;
}

export interface PlannedNotification {
  memberId: string;
  keys: string[];
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Wie lange nach der eingestellten Uhrzeit noch nachgeholt wird (falls der Zeitgeber ausfiel) */
const CATCH_UP_MINUTES = 120;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const isTimeDue = (nowMinutes: number, hhmm: string) => {
  const t = toMinutes(hhmm);
  return nowMinutes >= t && nowMinutes < t + CATCH_UP_MINUTES;
};

const list = (items: string[], max = 4) => (items.length <= max ? items.join(", ") : `${items.slice(0, max).join(", ")} und ${items.length - max} weitere`);

function dayWord(date: string, today: string) {
  const d = daysBetween(parsePlainDate(today), parsePlainDate(date));
  if (d === 0) return "Heute";
  if (d === 1) return "Morgen";
  const [, m, day] = date.split("-");
  return `Am ${Number(day)}.${Number(m)}.`;
}

/** Plant, welche Mitteilungen jetzt fällig sind. Rein funktional und testbar. */
export function planNotifications(input: PlanInput): PlannedNotification[] {
  const local = utcToZoned(input.now, input.timezone);
  const today = formatPlainDate(local.date);
  const tomorrow = formatPlainDate(addDays(local.date, 1));
  const nowMs = input.now.getTime();
  const waste = new Set(input.wasteCategoryIds);
  const out: PlannedNotification[] = [];

  for (const m of input.recipients) {
    const p = m.prefs;
    const fresh = (key: string) => !input.sent.has(`${m.id}|${key}`);
    const push = (n: Omit<PlannedNotification, "memberId">) => {
      if (n.keys.length && n.keys.every(fresh)) out.push({ memberId: m.id, ...n });
    };

    // Anstehende Termine
    if (p.events && m.access.calendar) {
      for (const o of input.occurrences) {
        if (o.allDay || (o.categoryId && waste.has(o.categoryId))) continue;
        if (p.eventsOnlyMine && o.memberIds.length > 0 && !o.memberIds.includes(m.id)) continue;
        const start = new Date(o.start).getTime();
        if (nowMs < start - p.eventLeadMinutes * 60_000 || nowMs >= start) continue;
        push({
          keys: [`ev:${o.key}`],
          title: o.title,
          body: `${dayWord(o.startDate, today)} um ${o.startTime} Uhr${o.location ? ` · ${o.location}` : ""}`,
          url: `/kalender?datum=${o.startDate}`,
          tag: `ev-${o.key}`,
        });
      }
    }

    // Müllabfuhr am Vorabend
    if (p.waste && m.access.calendar && isTimeDue(local.minutes, p.wasteTime)) {
      const pickups = input.occurrences.filter((o) => o.categoryId && waste.has(o.categoryId) && o.startDate <= tomorrow && o.endDate >= tomorrow);
      if (pickups.length) {
        push({
          keys: [`waste:${tomorrow}`],
          title: "Morgen ist Müllabfuhr",
          body: `${list([...new Set(pickups.map((o) => o.title))])} – Tonne heute rausstellen`,
          url: "/kalender",
          tag: "waste",
        });
      }
    }

    const morningDue = isTimeDue(local.minutes, p.morningTime);

    // Tagesüberblick
    if (p.morning && morningDue) {
      const events = m.access.calendar
        ? input.occurrences
            .filter((o) => o.startDate <= today && o.endDate >= today && (o.memberIds.length === 0 || o.memberIds.includes(m.id) || !p.eventsOnlyMine))
            .sort((a, b) => (a.allDay === b.allDay ? a.startTime.localeCompare(b.startTime) : a.allDay ? -1 : 1))
        : [];
      const tasks = m.access.household ? input.tasks.filter((t) => t.dueDate <= today && (t.memberIds.length === 0 || t.memberIds.includes(m.id))) : [];
      const meals = m.access.meals ? input.meals.filter((x) => x.date === today) : [];
      const parts: string[] = [];
      parts.push(
        events.length
          ? `${events.length} ${events.length === 1 ? "Termin" : "Termine"}: ${list(events.map((o) => (o.allDay ? o.title : `${o.startTime} ${o.title}`)), 3)}`
          : "Keine Termine",
      );
      if (tasks.length) parts.push(`${tasks.length} ${tasks.length === 1 ? "Aufgabe" : "Aufgaben"} fällig`);
      if (meals.length) parts.push(`Essen: ${list(meals.map((x) => x.title), 2)}`);
      push({ keys: [`morning:${today}`], title: `Guten Morgen, ${m.name}`, body: parts.join(" · "), url: "/", tag: "morning" });
    }

    // Geburtstage (andere Familienmitglieder)
    if (p.birthdays && morningDue) {
      const md = today.slice(5);
      const people = input.family.filter((f) => f.id !== m.id && f.birthday && f.birthday.slice(5) === md);
      if (people.length) {
        push({
          keys: [`bday:${today}`],
          title: "Heute ist Geburtstag 🎂",
          body: `${list(people.map((k) => k.name))} ${people.length > 1 ? "haben" : "hat"} heute Geburtstag`,
          url: "/familie",
          tag: "birthday",
        });
      }
    }

    // Fristen aus Dokumenten (Rechnungen, Verträge, Impfungen)
    if (p.deadlines && m.access.documents && morningDue) {
      for (const d of input.documents) {
        if (!d.dueDate || (d.kind === "invoice" && d.paid)) continue;
        const days = daysBetween(parsePlainDate(today), parsePlainDate(d.dueDate));
        if (days !== 7 && days !== 1 && days !== 0) continue;
        const when = days === 0 ? "heute" : days === 1 ? "morgen" : "in 7 Tagen";
        push({
          keys: [`doc:${d.id}:${d.dueDate}:${days}`],
          title: `Frist ${when}: ${d.title}`,
          body: d.dueNote ?? (d.kind === "invoice" ? "Rechnung bezahlen" : "Bitte erledigen"),
          url: "/dokumente",
          tag: `doc-${d.id}`,
        });
      }
    }

    // Einkaufsliste: neue Einträge von anderen (nicht nachts)
    if (p.shopping && m.access.shopping && local.minutes >= 7 * 60 && local.minutes < 21 * 60) {
      const items = input.shopping.filter((s) => s.addedBy !== m.id && fresh(`shop:${s.id}`));
      if (items.length) {
        out.push({
          memberId: m.id,
          keys: items.map((s) => `shop:${s.id}`),
          title: "Neu auf der Einkaufsliste",
          body: list(items.map((s) => s.name)),
          url: "/einkauf",
          tag: "shopping",
        });
      }
    }
  }
  return out;
}
