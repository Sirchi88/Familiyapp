import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseIcal } from "@/lib/ical";
import { icalToRows, normalizeRrule, subscriptionUid } from "@/features/calendar/ical-rows";
import { buildIcs, exportRule, foldLine, icsEscape, type FeedEvent } from "@/features/connections/ics";
import { hashShareToken, isShareTokenShape, newShareToken } from "@/features/connections/tokens";
import { isGoogleCalendarUrl, isSyncDue, subscriptionSchema } from "@/features/connections/schemas";
import { DEFAULT_PREFS, isTimeDue, planNotifications, type PlanInput, type PlanMember } from "@/features/notifications/plan";
import { prefsFromRow, prefsSchema, prefsToRow } from "@/features/notifications/prefs";
import type { Occurrence } from "@/features/calendar/occurrences";

const TZ = "Europe/Berlin";

describe("Geheime Tokens", () => {
  it("sind lang, URL-sicher und werden als SHA-256 gespeichert", () => {
    const t = newShareToken();
    expect(isShareTokenShape(t)).toBe(true);
    expect(t).not.toBe(newShareToken());
    expect(hashShareToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashShareToken(t)).toBe(createHash("sha256").update(t).digest("hex"));
  });
  it("lehnt kurze oder fremde Zeichen ab", () => {
    expect(isShareTokenShape("kurz")).toBe(false);
    expect(isShareTokenShape("a".repeat(40) + "/../")).toBe(false);
  });
});

describe("Kalender-Abo: Eingaben", () => {
  it("wandelt webcal in https um und erkennt Google", () => {
    const r = subscriptionSchema.parse({ name: " Google ", url: "webcal://calendar.google.com/calendar/ical/x/basic.ics", categoryId: "" });
    expect(r.url).toBe("https://calendar.google.com/calendar/ical/x/basic.ics");
    expect(r.categoryId).toBeNull();
    expect(isGoogleCalendarUrl(r.url)).toBe(true);
    expect(isGoogleCalendarUrl("https://example.com/a.ics")).toBe(false);
  });
  it("lehnt unsichere Adressen ab", () => {
    expect(subscriptionSchema.safeParse({ name: "X", url: "http://example.com/a.ics" }).success).toBe(false);
    expect(subscriptionSchema.safeParse({ name: "X", url: "javascript:alert(1)" }).success).toBe(false);
  });
  it("gleicht höchstens alle 3 Stunden automatisch ab", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(isSyncDue(null, now)).toBe(true);
    expect(isSyncDue("2026-12-04T10:00:00Z", now)).toBe(false);
    expect(isSyncDue("2026-12-04T08:59:00Z", now)).toBe(true);
  });
});

const GOOGLE_FEED = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:serie@google.com
DTSTART;TZID=Europe/Berlin:20261201T170000
DTEND;TZID=Europe/Berlin:20261201T180000
RRULE:FREQ=WEEKLY;BYDAY=TU;WKST=MO
EXDATE;TZID=Europe/Berlin:20261208T170000
SUMMARY:Turnen
DESCRIPTION:Halle 2
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:This is an event reminder
TRIGGER:-P0DT0H30M0S
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:serie@google.com
RECURRENCE-ID;TZID=Europe/Berlin:20261215T170000
DTSTART;TZID=Europe/Berlin:20261215T180000
DTEND;TZID=Europe/Berlin:20261215T190000
SUMMARY:Turnen (später)
END:VEVENT
BEGIN:VEVENT
UID:abgesagt@google.com
DTSTART:20261210T080000Z
DTEND:20261210T090000Z
STATUS:CANCELLED
SUMMARY:Fällt aus
END:VEVENT
BEGIN:VEVENT
UID:alt@google.com
DTSTART;VALUE=DATE:20250101
DTEND;VALUE=DATE:20250102
SUMMARY:Lange her
END:VEVENT
END:VCALENDAR`;

describe("iCal-Abo: Umwandlung", () => {
  const events = parseIcal(GOOGLE_FEED);
  const { rows } = icalToRows(events, {
    familyId: "f",
    timezone: TZ,
    categoryId: null,
    userId: "u",
    subscriptionId: "s1",
    notBefore: new Date("2026-11-01T00:00:00Z"),
  });

  it("ignoriert Erinnerungen (VALARM) im Termin", () => {
    expect(events[0].description).toBe("Halle 2");
  });
  it("nimmt ausgefallene und verschobene Vorkommen aus der Serie", () => {
    const serie = rows.find((r) => r.title === "Turnen")!;
    expect(serie.recurrence_rule).toBe("FREQ=WEEKLY;BYDAY=TU");
    expect(serie.recurrence_exceptions).toEqual(["2026-12-08", "2026-12-15"]);
  });
  it("übernimmt das verschobene Vorkommen als eigenen Termin", () => {
    const moved = rows.find((r) => r.title === "Turnen (später)")!;
    expect(moved.recurrence_rule).toBeNull();
    expect(moved.starts_at).toBe("2026-12-15T17:00:00.000Z");
    expect(moved.external_uid).toBe("sub:s1:serie@google.com#2026-12-15");
  });
  it("lässt abgesagte und alte Termine weg und kennzeichnet das Abo", () => {
    expect(rows.map((r) => r.title).sort()).toEqual(["Turnen", "Turnen (später)"]);
    expect(rows.every((r) => r.subscription_id === "s1" && r.external_uid.startsWith("sub:s1:"))).toBe(true);
    expect(subscriptionUid("a", "x".repeat(600))).toHaveLength(500);
  });
  it("normalisiert RRULEs auf Unterstütztes", () => {
    expect(normalizeRrule("FREQ=MONTHLY;UNTIL=20271231T225959Z;BYDAY=1MO")).toBe("FREQ=MONTHLY;UNTIL=20271231;BYDAY=1MO");
    expect(normalizeRrule("FREQ=HOURLY")).toBeNull();
    expect(normalizeRrule(undefined)).toBeNull();
  });
});

const base: FeedEvent = {
  id: "e1",
  title: "Zahnarzt, Mia; Kontrolle",
  description: "Zeile 1\nZeile 2",
  location: null,
  starts_at: "2026-12-10T09:00:00Z",
  ends_at: "2026-12-10T10:00:00Z",
  all_day: false,
  category_id: null,
  color: null,
  recurrence_rule: null,
  recurrence_exceptions: [],
  recurrence_parent_id: null,
  recurrence_date: null,
  dropoff_member_id: null,
  pickup_member_id: null,
  reminder_minutes: [],
  source: "manual",
  member_ids: [],
};

describe("Kalender-Feed (iCal-Export)", () => {
  it("maskiert Text und faltet lange Zeilen", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\;c\\\\d\\ne");
    const folded = foldLine("SUMMARY:" + "ä".repeat(60));
    expect(folded.split("\r\n ").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(folded.replaceAll("\r\n ", "")).toBe("SUMMARY:" + "ä".repeat(60));
  });

  it("exportiert Termine in Ortszeit mit TZID", () => {
    const ics = buildIcs({ name: "Familie", timezone: TZ, events: [base], now: new Date("2026-12-04T00:00:00Z") });
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20261210T100000");
    expect(ics).toContain("SUMMARY:Zahnarzt\\, Mia\; Kontrolle");
    expect(ics).toContain("DESCRIPTION:Zeile 1\\nZeile 2");
    expect(ics).toContain("UID:e1@family-hub");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("exportiert Serien mit EXDATE für Ausnahmen und geänderte Vorkommen", () => {
    const serie: FeedEvent = { ...base, id: "s", recurrence_rule: "FREQ=WEEKLY;UNTIL=20270630", recurrence_exceptions: ["2026-12-17"] };
    const override: FeedEvent = { ...base, id: "o", title: "Verschoben", recurrence_parent_id: "s", recurrence_date: "2026-12-24", starts_at: "2026-12-23T09:00:00Z", ends_at: "2026-12-23T10:00:00Z" };
    const ics = buildIcs({ name: "F", timezone: TZ, events: [serie, override] });
    expect(ics).toContain("RRULE:FREQ=WEEKLY;UNTIL=20270630T235959Z");
    expect(ics).toContain("EXDATE;TZID=Europe/Berlin:20261217T100000");
    expect(ics).toContain("EXDATE;TZID=Europe/Berlin:20261224T100000");
    expect(ics).toContain("UID:o@family-hub");
    expect(exportRule("FREQ=DAILY;UNTIL=20270101", true)).toBe("FREQ=DAILY;UNTIL=20270101");
  });

  it("ganztägige Termine als DATE mit exklusivem Ende", () => {
    const allDay: FeedEvent = { ...base, all_day: true, starts_at: "2026-12-09T23:00:00Z", ends_at: "2026-12-11T23:00:00Z" };
    const ics = buildIcs({ name: "F", timezone: TZ, events: [allDay] });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261210");
    expect(ics).toContain("DTEND;VALUE=DATE:20261212");
  });

  it("exportiert Termine aus abonnierten Kalendern nicht erneut", () => {
    const ics = buildIcs({ name: "F", timezone: TZ, events: [{ ...base, subscription_id: "x" }] });
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});

// ---------------------------------------------------------------------------
// Mitteilungen
// ---------------------------------------------------------------------------

const occ = (o: Partial<Occurrence> & Pick<Occurrence, "key" | "title" | "start" | "startDate" | "startTime">): Occurrence => ({
  eventId: o.key,
  occurrenceDate: null,
  seriesId: null,
  isRecurring: false,
  location: null,
  allDay: false,
  end: o.start,
  endDate: o.startDate,
  endTime: o.startTime,
  categoryId: null,
  color: null,
  memberIds: [],
  ...o,
});

const allAccess = { calendar: true, documents: true, shopping: true, household: true, meals: true };
const member = (id: string, prefs: Partial<typeof DEFAULT_PREFS> = {}, access: Partial<PlanMember["access"]> = {}): PlanMember => ({
  id,
  name: id === "papa" ? "Papa" : "Mia",
  access: { ...allAccess, ...access },
  prefs: { ...DEFAULT_PREFS, ...prefs },
});

function input(now: string, patch: Partial<PlanInput> = {}): PlanInput {
  return {
    now: new Date(now),
    timezone: TZ,
    recipients: [member("papa")],
    family: [
      { id: "papa", name: "Papa", birthday: "1985-03-01" },
      { id: "mia", name: "Mia", birthday: "2018-12-04" },
    ],
    occurrences: [],
    wasteCategoryIds: ["waste"],
    tasks: [],
    meals: [],
    documents: [],
    shopping: [],
    sent: new Set(),
    ...patch,
  };
}

// 4.12.2026, Europe/Berlin = UTC+1
const zahnarzt = occ({ key: "z", title: "Zahnarzt", start: "2026-12-04T14:00:00Z", startDate: "2026-12-04", startTime: "15:00", memberIds: ["mia"], location: "Praxis Dr. B" });
const restmuell = occ({ key: "w", title: "Restmüll", start: "2026-12-04T23:00:00Z", startDate: "2026-12-05", startTime: "00:00", allDay: true, categoryId: "waste" });

describe("Mitteilungen planen", () => {
  it("prüft Uhrzeiten mit Nachholfenster", () => {
    expect(isTimeDue(19 * 60, "19:00")).toBe(true);
    expect(isTimeDue(20 * 60 + 59, "19:00")).toBe(true);
    expect(isTimeDue(21 * 60, "19:00")).toBe(false);
    expect(isTimeDue(18 * 60 + 59, "19:00")).toBe(false);
  });

  it("erinnert vor Terminen gemäß Vorlaufzeit", () => {
    expect(planNotifications(input("2026-12-04T12:59:00Z", { occurrences: [zahnarzt] }))).toHaveLength(0);
    const [n] = planNotifications(input("2026-12-04T13:05:00Z", { occurrences: [zahnarzt] }));
    expect(n).toMatchObject({ memberId: "papa", title: "Zahnarzt", body: "Heute um 15:00 Uhr · Praxis Dr. B", keys: ["ev:z"], url: "/kalender?datum=2026-12-04" });
    expect(planNotifications(input("2026-12-04T14:00:00Z", { occurrences: [zahnarzt] }))).toHaveLength(0);
  });

  it("schickt nichts doppelt", () => {
    expect(planNotifications(input("2026-12-04T13:05:00Z", { occurrences: [zahnarzt], sent: new Set(["papa|ev:z"]) }))).toHaveLength(0);
  });

  it("„Nur meine Termine“ filtert Termine anderer", () => {
    const plan = planNotifications(input("2026-12-04T13:05:00Z", { occurrences: [zahnarzt], recipients: [member("papa", { eventsOnlyMine: true }), member("mia", { eventsOnlyMine: true })] }));
    expect(plan.map((p) => p.memberId)).toEqual(["mia"]);
  });

  it("Müllabfuhr am Vorabend zur eingestellten Uhrzeit", () => {
    expect(planNotifications(input("2026-12-04T17:30:00Z", { occurrences: [restmuell] }))).toHaveLength(0);
    const [n] = planNotifications(input("2026-12-04T18:05:00Z", { occurrences: [restmuell] }));
    expect(n).toMatchObject({ title: "Morgen ist Müllabfuhr", keys: ["waste:2026-12-05"] });
    expect(n.body).toContain("Restmüll");
    // Müll erzeugt keine normale Termin-Erinnerung
    expect(planNotifications(input("2026-12-04T22:30:00Z", { occurrences: [restmuell] }))).toHaveLength(0);
  });

  it("Tagesüberblick, Geburtstag und Fristen zur Morgenzeit", () => {
    const plan = planNotifications(
      input("2026-12-04T06:10:00Z", {
        recipients: [member("papa", { morning: true })],
        occurrences: [zahnarzt],
        tasks: [{ title: "Müll rausbringen", dueDate: "2026-12-04", memberIds: [] }],
        meals: [{ date: "2026-12-04", slot: "dinner", title: "Lasagne" }],
        documents: [
          { id: "d1", title: "Stromrechnung", kind: "invoice", dueDate: "2026-12-11", paid: false, dueNote: null },
          { id: "d2", title: "Bezahlt", kind: "invoice", dueDate: "2026-12-05", paid: true, dueNote: null },
          { id: "d3", title: "Vertrag", kind: "contract", dueDate: "2026-12-06", paid: false, dueNote: null },
        ],
      }),
    );
    const morning = plan.find((p) => p.tag === "morning")!;
    expect(morning.body).toBe("1 Termin: 15:00 Zahnarzt · 1 Aufgabe fällig · Essen: Lasagne");
    expect(plan.find((p) => p.tag === "birthday")!.body).toBe("Mia hat heute Geburtstag");
    expect(plan.filter((p) => p.tag.startsWith("doc-")).map((p) => p.title)).toEqual(["Frist in 7 Tagen: Stromrechnung"]);
  });

  it("Kinder ohne Dokumentenzugriff bekommen keine Fristen", () => {
    const plan = planNotifications(
      input("2026-12-04T06:10:00Z", {
        recipients: [member("mia", {}, { documents: false })],
        documents: [{ id: "d1", title: "Stromrechnung", kind: "invoice", dueDate: "2026-12-04", paid: false, dueNote: null }],
      }),
    );
    expect(plan.some((p) => p.tag.startsWith("doc-"))).toBe(false);
  });

  it("Einkaufsliste: nur Einträge anderer, nicht nachts, jeder Eintrag einmal", () => {
    const shopping = [
      { id: "i1", name: "Milch", addedBy: "mia" },
      { id: "i2", name: "Brot", addedBy: "papa" },
    ];
    const prefs = { shopping: true };
    const [n] = planNotifications(input("2026-12-04T10:00:00Z", { recipients: [member("papa", prefs)], shopping }));
    expect(n).toMatchObject({ body: "Milch", keys: ["shop:i1"] });
    expect(planNotifications(input("2026-12-04T21:30:00Z", { recipients: [member("papa", prefs)], shopping }))).toHaveLength(0);
    expect(planNotifications(input("2026-12-04T10:15:00Z", { recipients: [member("papa", prefs)], shopping, sent: new Set(["papa|shop:i1"]) }))).toHaveLength(0);
  });

  it("ohne Kalenderrecht keine Termin-/Müll-Mitteilungen", () => {
    const plan = planNotifications(input("2026-12-04T18:05:00Z", { recipients: [member("mia", {}, { calendar: false })], occurrences: [restmuell, zahnarzt] }));
    expect(plan).toHaveLength(0);
  });
});

describe("Mitteilungs-Einstellungen", () => {
  it("Standard: Termine, Müll, Geburtstage, Fristen an – Überblick und Einkauf aus", () => {
    expect(prefsFromRow(null)).toEqual(DEFAULT_PREFS);
    expect(DEFAULT_PREFS).toMatchObject({ events: true, waste: true, birthdays: true, deadlines: true, morning: false, shopping: false });
  });
  it("Umwandlung DB ↔ App ist verlustfrei", () => {
    const row = { ...prefsToRow({ ...DEFAULT_PREFS, wasteTime: "18:30" }), waste_time: "18:30:00" };
    expect(prefsFromRow(row).wasteTime).toBe("18:30");
  });
  it("prüft Vorlaufzeit und Uhrzeit", () => {
    expect(prefsSchema.safeParse({ ...DEFAULT_PREFS, eventLeadMinutes: 7 }).success).toBe(false);
    expect(prefsSchema.safeParse({ ...DEFAULT_PREFS, wasteTime: "25:00" }).success).toBe(false);
    expect(prefsSchema.safeParse(DEFAULT_PREFS).success).toBe(true);
  });
});
