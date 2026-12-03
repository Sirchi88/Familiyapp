import { describe, expect, it } from "vitest";
import { zonedToUtc, utcToZoned } from "@/lib/timezone";
import { easterSunday, publicHolidays } from "@/lib/holidays";
import { parseIcal } from "@/lib/ical";

describe("Zeitzonen", () => {
  it("rechnet Winter- und Sommerzeit korrekt um", () => {
    expect(zonedToUtc({ year: 2026, month: 12, day: 4 }, "08:00", "Europe/Berlin").toISOString()).toBe("2026-12-04T07:00:00.000Z");
    expect(zonedToUtc({ year: 2027, month: 7, day: 1 }, "08:00", "Europe/Berlin").toISOString()).toBe("2027-07-01T06:00:00.000Z");
    // Tag der Zeitumstellung (28.03.2027)
    expect(zonedToUtc({ year: 2027, month: 3, day: 28 }, "12:00", "Europe/Berlin").toISOString()).toBe("2027-03-28T10:00:00.000Z");
  });
  it("wandelt zurück in Ortszeit", () => {
    expect(utcToZoned("2026-12-04T23:30:00Z", "Europe/Berlin")).toEqual({ date: { year: 2026, month: 12, day: 5 }, time: "00:30", minutes: 30 });
  });
});

describe("Feiertage", () => {
  it("berechnet Ostern", () => {
    expect(easterSunday(2026)).toEqual({ year: 2026, month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ year: 2027, month: 3, day: 28 });
  });
  it("kennt die bayerischen Feiertage 2027", () => {
    const names = publicHolidays(2027, "BY").filter((h) => !h.partial).map((h) => `${h.date} ${h.name}`);
    expect(names).toEqual([
      "2027-01-01 Neujahr",
      "2027-01-06 Heilige Drei Könige",
      "2027-03-26 Karfreitag",
      "2027-03-29 Ostermontag",
      "2027-05-01 Tag der Arbeit",
      "2027-05-06 Christi Himmelfahrt",
      "2027-05-17 Pfingstmontag",
      "2027-05-27 Fronleichnam",
      "2027-10-03 Tag der Deutschen Einheit",
      "2027-11-01 Allerheiligen",
      "2027-12-25 1. Weihnachtsfeiertag",
      "2027-12-26 2. Weihnachtsfeiertag",
    ]);
    expect(publicHolidays(2027, "BY").find((h) => h.name === "Mariä Himmelfahrt")?.partial).toBeTruthy();
  });
  it("unterscheidet Bundesländer", () => {
    expect(publicHolidays(2026, "BE").some((h) => h.name === "Fronleichnam")).toBe(false);
    expect(publicHolidays(2026, "SN").find((h) => h.name === "Buß- und Bettag")?.date).toBe("2026-11-18");
  });
});

describe("iCal-Import", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:abc-1@entsorger",
    "DTSTART;VALUE=DATE:20270108",
    "DTEND;VALUE=DATE:20270109",
    "SUMMARY:Restmüll\\, 2-wöchentlich",
    "DESCRIPTION:Tonne bitte bis 6 Uhr\\n bereitstellen",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;TZID=Europe/Berlin:20270112T190000",
    "DTEND;TZID=Europe/Berlin:20270112T203000",
    "SUMMARY:Elternabend Kita Sonnens",
    " chein",
    "RRULE:FREQ=MONTHLY;COUNT=3",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  it("liest ganztägige und zeitgebundene Termine", () => {
    const events = parseIcal(ics);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ uid: "abc-1@entsorger", summary: "Restmüll, 2-wöchentlich", allDay: true, start: { date: "2027-01-08" } });
    expect(events[0].description).toBe("Tonne bitte bis 6 Uhr\n bereitstellen");
    expect(events[1]).toMatchObject({ summary: "Elternabend Kita Sonnenschein", allDay: false, start: { date: "2027-01-12", time: "19:00", tzid: "Europe/Berlin" }, rrule: "FREQ=MONTHLY;COUNT=3" });
    expect(events[1].uid).toMatch(/^gen-/);
  });
});
