import { describe, expect, it } from "vitest";
import { daysBetween, greetingFor, hourIn, todayIn, upcomingBirthdays } from "@/lib/dates";

const people = [
  { name: "Mia", birthday: "2019-05-04" },
  { name: "Ben", birthday: "1985-12-24" },
  { name: "Leap", birthday: "2016-02-29" },
  { name: "Ohne", birthday: null },
];

describe("upcomingBirthdays", () => {
  it("sortiert nach nächstem Termin und berechnet das neue Alter", () => {
    const res = upcomingBirthdays(people, (p) => p.birthday, { year: 2026, month: 12, day: 3 });
    expect(res.map((r) => r.item.name)).toEqual(["Ben", "Leap", "Mia"]);
    expect(res[0]).toMatchObject({ daysUntil: 21, turnsAge: 41 });
    expect(res[2]).toMatchObject({ turnsAge: 8, date: { year: 2027, month: 5, day: 4 } });
  });

  it("erkennt Geburtstage am heutigen Tag", () => {
    const res = upcomingBirthdays(people, (p) => p.birthday, { year: 2026, month: 5, day: 4 });
    expect(res[0]).toMatchObject({ daysUntil: 0, turnsAge: 7 });
  });

  it("feiert den 29. Februar in Nicht-Schaltjahren am 28. Februar", () => {
    const res = upcomingBirthdays([people[2]], (p) => p.birthday, { year: 2027, month: 2, day: 1 });
    expect(res[0].date).toEqual({ year: 2027, month: 2, day: 28 });
    const leap = upcomingBirthdays([people[2]], (p) => p.birthday, { year: 2028, month: 2, day: 1 });
    expect(leap[0].date).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it("filtert nach Zeitraum", () => {
    const res = upcomingBirthdays(people, (p) => p.birthday, { year: 2026, month: 12, day: 3 }, 30);
    expect(res).toHaveLength(1);
  });
});

describe("Zeitzonen", () => {
  it("bestimmt das Datum in der Zeitzone der Familie", () => {
    const instant = new Date("2026-12-31T23:30:00Z");
    expect(todayIn("Europe/Berlin", instant)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(todayIn("Europe/London", instant)).toEqual({ year: 2026, month: 12, day: 31 });
    expect(hourIn("Europe/Berlin", instant)).toBe(0);
  });

  it("rechnet Tagesdifferenzen über Sommerzeitwechsel korrekt", () => {
    expect(daysBetween({ year: 2026, month: 3, day: 28 }, { year: 2026, month: 3, day: 30 })).toBe(2);
  });

  it("liefert passende Begrüßungen", () => {
    expect(greetingFor(7)).toBe("Guten Morgen");
    expect(greetingFor(13)).toBe("Hallo");
    expect(greetingFor(19)).toBe("Guten Abend");
  });
});
