import { describe, expect, it } from "vitest";
import { addHour, eventToolInput, resolveNames, summarize, toEventPayload } from "@/features/assistant/proposals";
import { BASE_RULES, ageOn, buildContext, conversationTitle } from "@/features/assistant/prompt";
import { normalizeExtraction } from "@/features/assistant/extraction";

const PEOPLE = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Anna Müller" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Mia" },
];

describe("Namen auflösen", () => {
  it("findet Personen unabhängig von Schreibweise und auch per Vorname", () => {
    expect(resolveNames(["mia", "Anna"], PEOPLE)).toEqual({ ids: [PEOPLE[1].id, PEOPLE[0].id], unknown: [] });
  });
  it("meldet Unbekannte statt zu raten", () => {
    expect(resolveNames(["Tom"], PEOPLE)).toEqual({ ids: [], unknown: ["Tom"] });
  });
  it("keine Dubletten", () => {
    expect(resolveNames(["Mia", "MIA"], PEOPLE).ids).toHaveLength(1);
  });
});

describe("Termin-Vorschlag", () => {
  it("ohne Uhrzeit ganztägig", () => {
    const p = toEventPayload(eventToolInput.parse({ title: "Ausflug", date: "2026-12-12" }), []);
    expect(p).toMatchObject({ allDay: true, startDate: "2026-12-12", endDate: "2026-12-12" });
  });
  it("ohne Ende eine Stunde", () => {
    const p = toEventPayload(eventToolInput.parse({ title: "Zahnarzt", date: "2026-12-08", start_time: "15:00" }), [PEOPLE[1].id]);
    expect(p).toMatchObject({ allDay: false, startTime: "15:00", endTime: "16:00", memberIds: [PEOPLE[1].id] });
  });
  it("Ende vor Beginn wird korrigiert", () => {
    expect(toEventPayload(eventToolInput.parse({ title: "X", date: "2026-12-08", start_time: "15:00", end_time: "14:00" }), []).endTime).toBe("16:00");
  });
  it("addHour bleibt am selben Tag", () => {
    expect(addHour("09:30")).toBe("10:30");
    expect(addHour("23:15")).toBe("23:59");
  });
  it("lehnt ungültige Eingaben ab", () => {
    expect(eventToolInput.safeParse({ title: "X", date: "morgen" }).success).toBe(false);
    expect(eventToolInput.safeParse({ title: "X", date: "2026-12-08", start_time: "25:00" }).success).toBe(false);
  });
});

describe("Zusammenfassungen", () => {
  it("Termin", () => {
    const p = toEventPayload(eventToolInput.parse({ title: "Zahnarzt Mia", date: "2026-12-08", start_time: "15:00", location: "Praxis Huber" }), [PEOPLE[1].id]);
    expect(summarize("event", p, (id) => PEOPLE.find((x) => x.id === id)!.name)).toBe("Zahnarzt Mia · Di., 8. Dez., 15:00–16:00 Uhr · Praxis Huber · Mia");
  });
  it("Einkauf", () => {
    expect(summarize("shopping", { items: [{ name: "Milch", quantity: 2, unit: "l" }, { name: "Brot", quantity: null, unit: null }] })).toBe("2 l Milch, Brot");
  });
  it("Ausgabe", () => {
    expect(summarize("expense", { amount: 12.5, date: "2026-12-04", description: "Bäcker", categoryId: null })).toMatch(/12,50\s€ · Bäcker · Fr\., 4\. Dez\./);
  });
  it("Essen", () => {
    expect(summarize("meal", { date: "2026-12-05", slot: "dinner", title: "Pizza", recipeId: null, servings: 4 })).toBe("Abendessen Sa., 5. Dez.: Pizza");
  });
  it("ungültige Nutzdaten werden nicht angezeigt", () => {
    expect(() => summarize("task", { title: 1 })).toThrow();
  });
});

describe("Prompt", () => {
  const base = { familyName: "Müller", memberName: "Mia", role: "child" as const, age: 7, today: "2026-12-04", weekday: "Freitag", time: "17:00", timezone: "Europe/Berlin", location: "Mindelheim", canPropose: true };
  it("feste Regeln verbieten Erfinden und direktes Speichern", () => {
    expect(BASE_RULES).toMatch(/Erfinde nie/);
    expect(BASE_RULES).toMatch(/kannst selbst nichts speichern/);
  });
  it("Kinder bekommen kindgerechte Regeln", () => {
    expect(buildContext(base)).toMatch(/mit einem Kind/);
    expect(buildContext({ ...base, role: "parent", age: null })).not.toMatch(/mit einem Kind/);
  });
  it("ohne Schreibrecht keine Vorschläge", () => {
    expect(buildContext({ ...base, canPropose: false })).toMatch(/keine Einträge vorschlagen/);
  });
  it("Alter", () => {
    expect(ageOn("2019-05-04", "2026-12-04")).toBe(7);
    expect(ageOn("2019-12-05", "2026-12-04")).toBe(6);
    expect(ageOn(null, "2026-12-04")).toBeNull();
  });
  it("Gesprächstitel", () => {
    expect(conversationTitle("  Was   steht morgen an? ")).toBe("Was steht morgen an?");
    expect(conversationTitle("x".repeat(100)).length).toBeLessThanOrEqual(60);
  });
});

describe("Dokument auslesen", () => {
  it("übernimmt nur gültige Angaben", () => {
    const s = normalizeExtraction(
      { title: " Rechnung Zahnarzt ", kind: "invoice", issuer: "", document_date: "2026-11-30", due_date: "14.12.2026", due_note: null, amount: 89.999, member_name: "mia" },
      PEOPLE,
    );
    expect(s).toEqual({ title: "Rechnung Zahnarzt", kind: "invoice", issuer: null, documentDate: "2026-11-30", dueDate: null, dueNote: null, amount: 90, memberId: PEOPLE[1].id });
  });
  it("verwirft unsinnige Beträge und unbekannte Personen", () => {
    const s = normalizeExtraction({ title: "", kind: "other", issuer: null, document_date: null, due_date: null, due_note: null, amount: -5, member_name: "Tom" }, PEOPLE);
    expect(s).toMatchObject({ title: "Dokument", amount: null, memberId: null });
  });
});
