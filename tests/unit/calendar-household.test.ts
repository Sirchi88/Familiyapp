import { describe, expect, it } from "vitest";
import { expandEvents, findConflicts, seriesUntil, type EventRecord } from "@/features/calendar/occurrences";
import { suggestFollowUps } from "@/features/calendar/followups";
import { dueGroup, groupTasks } from "@/features/household/grouping";
import { parsePlainDate } from "@/lib/dates";

const TZ = "Europe/Berlin";
const base: EventRecord = {
  id: "s",
  title: "Schwimmen",
  description: null,
  location: null,
  starts_at: "2026-12-07T15:00:00Z", // Mo 16:00 Berlin
  ends_at: "2026-12-07T16:00:00Z",
  all_day: false,
  category_id: null,
  color: null,
  recurrence_rule: "FREQ=WEEKLY;BYDAY=MO",
  recurrence_exceptions: [],
  recurrence_parent_id: null,
  recurrence_date: null,
  dropoff_member_id: null,
  pickup_member_id: null,
  reminder_minutes: [],
  source: "manual",
  member_ids: ["kind"],
};
const range = [parsePlainDate("2026-12-01"), parsePlainDate("2026-12-31")] as const;

describe("expandEvents", () => {
  it("expandiert wöchentliche Serien mit lokaler Uhrzeit", () => {
    const occ = expandEvents([base], ...range, TZ);
    expect(occ.map((o) => o.startDate)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(occ.every((o) => o.startTime === "16:00")).toBe(true);
  });

  it("überspringt Ausnahmen und ersetzt Einzeländerungen", () => {
    const override: EventRecord = {
      ...base,
      id: "o",
      title: "Schwimmen (verlegt)",
      recurrence_rule: null,
      recurrence_parent_id: "s",
      recurrence_date: "2026-12-14",
      starts_at: "2026-12-15T15:00:00Z",
      ends_at: "2026-12-15T16:00:00Z",
    };
    const occ = expandEvents([{ ...base, recurrence_exceptions: ["2026-12-21"] }, override], ...range, TZ);
    expect(occ.map((o) => `${o.startDate} ${o.title}`)).toEqual([
      "2026-12-07 Schwimmen",
      "2026-12-15 Schwimmen (verlegt)",
      "2026-12-28 Schwimmen",
    ]);
  });

  it("speichert ganztägige Termine mit exklusivem Ende und zeigt inklusives Ende", () => {
    const urlaub: EventRecord = {
      ...base,
      id: "u",
      recurrence_rule: null,
      all_day: true,
      starts_at: "2026-12-23T23:00:00Z", // 24.12. 00:00 Berlin
      ends_at: "2026-12-26T23:00:00Z", // 27.12. 00:00 Berlin
    };
    const [o] = expandEvents([urlaub], ...range, TZ);
    expect([o.startDate, o.endDate]).toEqual(["2026-12-24", "2026-12-26"]);
  });
});

describe("findConflicts", () => {
  const occ = expandEvents([base], ...range, TZ);
  it("findet Überschneidungen bei gleicher Person", () => {
    const c = findConflicts({ start: "2026-12-14T15:30:00Z", end: "2026-12-14T17:00:00Z", allDay: false, memberIds: ["kind"] }, occ);
    expect(c).toHaveLength(1);
  });
  it("ignoriert andere Personen, angrenzende Zeiten und die eigene Serie", () => {
    expect(findConflicts({ start: "2026-12-14T15:30:00Z", end: "2026-12-14T17:00:00Z", allDay: false, memberIds: ["papa"] }, occ)).toHaveLength(0);
    expect(findConflicts({ start: "2026-12-14T16:00:00Z", end: "2026-12-14T17:00:00Z", allDay: false, memberIds: ["kind"] }, occ)).toHaveLength(0);
    expect(
      findConflicts({ start: "2026-12-14T15:30:00Z", end: "2026-12-14T17:00:00Z", allDay: false, memberIds: ["kind"], excludeEventIds: ["s"] }, occ),
    ).toHaveLength(0);
  });
});

describe("seriesUntil", () => {
  it("berechnet das Serienende aus COUNT und UNTIL", () => {
    expect(seriesUntil("FREQ=WEEKLY;COUNT=3", "2026-12-07")).toBe("2026-12-21");
    expect(seriesUntil("FREQ=DAILY;UNTIL=20261231", "2026-12-07")).toBe("2026-12-31");
    expect(seriesUntil("FREQ=DAILY", "2026-12-07")).toBeNull();
  });
});

describe("suggestFollowUps", () => {
  it("schlägt passende Folgeaufgaben vor", () => {
    expect(suggestFollowUps("Kindergeburtstag Lena").map((s) => s.title)).toContain("Geschenk besorgen");
    expect(suggestFollowUps("Zahnarzt Mia").length).toBeGreaterThan(0);
    expect(suggestFollowUps("Kaffee mit Tom")).toEqual([]);
  });
});

describe("Aufgabengruppen", () => {
  const today = "2026-12-03";
  it("ordnet Fälligkeiten zu", () => {
    expect(dueGroup("2026-12-01", today)).toBe("overdue");
    expect(dueGroup(today, today)).toBe("today");
    expect(dueGroup("2026-12-04", today)).toBe("tomorrow");
    expect(dueGroup("2026-12-10", today)).toBe("week");
    expect(dueGroup("2026-12-11", today)).toBe("later");
    expect(dueGroup(null, today)).toBe("none");
  });
  it("sortiert nach Datum und Priorität", () => {
    const g = groupTasks(
      [
        { title: "B", due_date: today, priority: "normal" },
        { title: "A", due_date: today, priority: "high" },
        { title: "C", due_date: null, priority: "low" },
      ],
      today,
    );
    expect(g.map((x) => x.group)).toEqual(["today", "none"]);
    expect(g[0].tasks.map((t) => t.title)).toEqual(["A", "B"]);
  });
});
