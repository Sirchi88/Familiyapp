import { describe, expect, it } from "vitest";
import { describeRule, expandRule, nextOccurrence, parseRule, serializeRule } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";

const d = parsePlainDate;
const fmt = (list: { year: number; month: number; day: number }[]) => list.map(formatPlainDate);

describe("parseRule / serializeRule", () => {
  it("liest und schreibt Regeln verlustfrei", () => {
    const raw = "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270131";
    expect(serializeRule(parseRule(raw))).toBe(raw);
    expect(parseRule("FREQ=MONTHLY;BYDAY=-1FR").byDay).toEqual([{ day: "FR", ordinal: -1 }]);
  });
  it("lehnt Unsinn ab", () => {
    expect(() => parseRule("FREQ=HOURLY")).toThrow();
    expect(() => parseRule("FREQ=DAILY;INTERVAL=0")).toThrow();
  });
});

describe("expandRule", () => {
  it("täglich mit COUNT", () => {
    const r = expandRule(parseRule("FREQ=DAILY;COUNT=3"), d("2026-12-30"), d("2026-12-01"), d("2027-02-01"));
    expect(fmt(r)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });

  it("COUNT zählt ab Serienbeginn, nicht ab Abfragebereich", () => {
    const r = expandRule(parseRule("FREQ=DAILY;COUNT=5"), d("2026-12-01"), d("2026-12-04"), d("2026-12-31"));
    expect(fmt(r)).toEqual(["2026-12-04", "2026-12-05"]);
  });

  it("wöchentlich an mehreren Tagen, alle zwei Wochen", () => {
    const r = expandRule(parseRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH"), d("2026-12-01"), d("2026-12-01"), d("2026-12-31"));
    expect(fmt(r)).toEqual(["2026-12-01", "2026-12-03", "2026-12-15", "2026-12-17", "2026-12-29", "2026-12-31"]);
  });

  it("monatlich am 31. überspringt kurze Monate (RFC 5545)", () => {
    const r = expandRule(parseRule("FREQ=MONTHLY"), d("2027-01-31"), d("2027-01-01"), d("2027-05-31"));
    expect(fmt(r)).toEqual(["2027-01-31", "2027-03-31", "2027-05-31"]);
  });

  it("monatlich am letzten Freitag und am 2. Montag", () => {
    expect(fmt(expandRule(parseRule("FREQ=MONTHLY;BYDAY=-1FR"), d("2026-12-01"), d("2026-12-01"), d("2027-02-28")))).toEqual([
      "2026-12-25",
      "2027-01-29",
      "2027-02-26",
    ]);
    expect(fmt(expandRule(parseRule("FREQ=MONTHLY;BYDAY=2MO"), d("2027-01-01"), d("2027-01-01"), d("2027-02-28")))).toEqual([
      "2027-01-11",
      "2027-02-08",
    ]);
  });

  it("jährlich mit UNTIL", () => {
    const r = expandRule(parseRule("FREQ=YEARLY;UNTIL=20290101"), d("2026-05-04"), d("2026-01-01"), d("2035-01-01"));
    expect(fmt(r)).toEqual(["2026-05-04", "2027-05-04", "2028-05-04"]);
  });

  it("nextOccurrence für wiederkehrende Aufgaben", () => {
    const rule = parseRule("FREQ=WEEKLY;BYDAY=FR");
    expect(formatPlainDate(nextOccurrence(rule, d("2026-12-04"), d("2026-12-04"))!)).toBe("2026-12-11");
    // Erledigung verspätet: nächster Termin liegt nach dem Erledigungstag
    expect(formatPlainDate(nextOccurrence(rule, d("2026-12-04"), d("2026-12-15"))!)).toBe("2026-12-18");
  });

  it("beschreibt Regeln auf Deutsch", () => {
    expect(describeRule(parseRule("FREQ=WEEKLY;BYDAY=MO,WE"))).toBe("Wöchentlich am Mo, Mi");
    expect(describeRule(parseRule("FREQ=MONTHLY;BYDAY=-1FR"))).toBe("Monatlich am letzten Freitag");
  });
});
