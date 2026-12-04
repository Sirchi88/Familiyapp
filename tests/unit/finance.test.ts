import { describe, expect, it } from "vitest";
import { formatEuro, parseAmount, parseDate, sumAmounts } from "@/lib/money";
import { guessMapping, parseCsv, rowHash, toTransactions } from "@/features/finance/csv";
import { suggestCategoryKey } from "@/features/finance/categorize";
import { monthLabel, monthRange, monthlyEquivalent, noticeDeadline, noticeStatus, shiftMonth } from "@/features/finance/contracts";
import { budgetStatus } from "@/features/finance/charts";

describe("parseAmount", () => {
  it.each([
    ["12,50", 12.5],
    ["-12,50", -12.5],
    ["1.234,56", 1234.56],
    ["-1.234,56 €", -1234.56],
    ["1,234.56", 1234.56],
    ["12.5", 12.5],
    ["1.234", 1234],
    ["(12,50)", -12.5],
    ["12,50-", -12.5],
    ["+3,00", 3],
    ["EUR 7,99", 7.99],
  ])("%s → %s", (raw, expected) => expect(parseAmount(raw)).toBe(expected));

  it.each(["", "abc", "12,5x", "--"])("ungültig: %s", (raw) => expect(parseAmount(raw)).toBeNull());
});

describe("parseDate", () => {
  it("liest deutsche und ISO-Daten", () => {
    expect(parseDate("31.12.2026")).toBe("2026-12-31");
    expect(parseDate("1.2.26")).toBe("2026-02-01");
    expect(parseDate("2026-03-05")).toBe("2026-03-05");
    expect(parseDate("2026-03-05T10:00:00")).toBe("2026-03-05");
  });
  it("lehnt unmögliche Daten ab", () => {
    expect(parseDate("31.02.2026")).toBeNull();
    expect(parseDate("Buchungstag")).toBeNull();
  });
});

describe("Beträge", () => {
  it("summiert ohne Gleitkommafehler", () => expect(sumAmounts([0.1, 0.2, 0.3])).toBe(0.6));
  it("formatiert in Euro", () => expect(formatEuro(1234.5).replace(/\s/g, " ")).toBe("1.234,50 €"));
});

const SPARKASSE = `"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"Betrag";"Waehrung"
"DE00123";"02.12.26";"02.12.26";"KARTENZAHLUNG";"LIDL SAGT DANKE";"LIDL DIENSTLEISTUNG";"DE11";"-54,30";"EUR"
"DE00123";"01.12.26";"01.12.26";"GUTSCHRIFT";"Gehalt Dezember";"Firma GmbH";"DE22";"3.120,00";"EUR"
"DE00123";"01.12.26";"01.12.26";"LASTSCHRIFT";"Netflix.com
Abo";"Netflix International";"DE33";"-13,99";"EUR"
"DE00123";"03.12.26";"03.12.26";"KARTENZAHLUNG";"LIDL SAGT DANKE";"LIDL DIENSTLEISTUNG";"DE11";"-54,30";"EUR"
"DE00123";"03.12.26";"03.12.26";"KARTENZAHLUNG";"LIDL SAGT DANKE";"LIDL DIENSTLEISTUNG";"DE11";"-54,30";"EUR"
"DE00123";"";"";"";"Summe";"";"";"";"EUR"`;

const PREAMBLE = `﻿Kontoinhaber;Max Muster
Zeitraum;01.12.2026 - 31.12.2026

Buchungsdatum;Wertstellung;Status;Zahlungspflichtige*r;Zahlungsempfänger*in;Verwendungszweck;Umsatztyp;Betrag (€)
04.12.2026;04.12.2026;Gebucht;Max;dm-drogerie markt;Einkauf;Ausgang;-23,45
05.12.2026;05.12.2026;Gebucht;Familienkasse;Max;Kindergeld 12/2026;Eingang;255,00`;

describe("CSV-Import", () => {
  it("erkennt Trennzeichen, Kopfzeile und mehrzeilige Felder", () => {
    const t = parseCsv(SPARKASSE);
    expect(t.delimiter).toBe(";");
    expect(t.headers[1]).toBe("Buchungstag");
    expect(t.rows).toHaveLength(6);
    expect(t.rows[2][4]).toBe("Netflix.com\nAbo");
  });

  it("ordnet Spalten zu und überspringt ungültige Zeilen", () => {
    const t = parseCsv(SPARKASSE);
    const m = guessMapping(t.headers)!;
    expect(m).toEqual({ date: 1, amount: 7, description: 4, counterparty: 5 });
    const { items, skipped } = toTransactions(t, m);
    expect(skipped).toBe(1);
    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({ date: "2026-12-02", amount: -54.3, description: "LIDL SAGT DANKE", counterparty: "LIDL DIENSTLEISTUNG" });
    expect(items[1].amount).toBe(3120);
    expect(items[2].description).toBe("Netflix.com Abo");
  });

  it("gleiche Zeilen in einer Datei bekommen unterschiedliche, stabile Hashes", () => {
    const t = parseCsv(SPARKASSE);
    const a = toTransactions(t, guessMapping(t.headers)!).items;
    const b = toTransactions(parseCsv(SPARKASSE), guessMapping(t.headers)!).items;
    expect(a[3].hash).not.toBe(a[4].hash);
    expect(a.map((i) => i.hash)).toEqual(b.map((i) => i.hash));
    expect(a[0].hash).toMatch(/^csv:[0-9a-f]+$/);
    expect(rowHash(["x"])).not.toBe(rowHash(["y"]));
  });

  it("überspringt Vorspann und erkennt andere Spaltennamen", () => {
    const t = parseCsv(PREAMBLE);
    expect(t.headers[0]).toBe("Buchungsdatum");
    const m = guessMapping(t.headers)!;
    expect(t.headers[m.amount]).toBe("Betrag (€)");
    expect(t.headers[m.description]).toBe("Verwendungszweck");
    const { items } = toTransactions(t, m);
    expect(items.map((i) => i.amount)).toEqual([-23.45, 255]);
  });

  it("gibt null zurück, wenn Datum oder Betrag fehlen", () => {
    expect(guessMapping(["Name", "Text", "Notiz"])).toBeNull();
  });
});

describe("Kategorie-Vorschläge", () => {
  it.each([
    ["LIDL DIENSTLEISTUNG LIDL SAGT DANKE", "expense", "groceries"],
    ["ALDI SUED", "expense", "groceries"],
    ["Kaufland Mindelheim", "expense", "groceries"],
    ["dm-drogerie markt", "expense", "drugstore"],
    ["ARAL Station", "expense", "mobility"],
    ["Netflix International", "expense", "subscriptions"],
    ["Allianz Versicherungs-AG", "expense", "insurance"],
    ["Familienkasse Kindergeld", "income", "child_benefit"],
    ["Firma GmbH Gehalt Dezember", "income", "salary"],
  ] as const)("%s → %s", (text, kind, key) => expect(suggestCategoryKey(text, kind)).toBe(key));

  it("schlägt nichts Falsches vor", () => {
    expect(suggestCategoryKey("Überweisung an Oma", "expense")).toBeNull();
    expect(suggestCategoryKey("Gehalt", "expense")).toBeNull();
    expect(suggestCategoryKey("Lidl", "income")).toBeNull();
  });
});

describe("Verträge & Monate", () => {
  it("rechnet auf den Monat um", () => {
    expect(monthlyEquivalent(120, "yearly")).toBe(10);
    expect(monthlyEquivalent(90, "quarterly")).toBe(30);
    expect(monthlyEquivalent(50, "monthly")).toBe(50);
  });

  it("berechnet die Kündigungsfrist", () => {
    expect(noticeDeadline("2027-03-31", 90)).toBe("2026-12-31");
    expect(noticeDeadline(null, 90)).toBeNull();
    expect(noticeStatus("2027-03-31", 90, "2026-12-20")).toEqual({ deadline: "2026-12-31", daysLeft: 11, level: "urgent" });
    expect(noticeStatus("2027-03-31", 90, "2026-11-20")?.level).toBe("soon");
    expect(noticeStatus("2027-03-31", 90, "2026-08-01")?.level).toBe("ok");
    expect(noticeStatus("2027-03-31", 90, "2027-01-05")?.level).toBe("passed");
  });

  it("navigiert Monate", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-06", -5)).toBe("2026-01");
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthLabel("2026-12")).toBe("Dezember 2026");
  });
});

describe("Budget-Status", () => {
  it("im Rahmen, knapp und überzogen", () => {
    expect(budgetStatus(200, 600, 0.5).level).toBe("ok");
    expect(budgetStatus(450, 600, 0.5).level).toBe("warn");
    expect(budgetStatus(560, 600, 0.95).level).toBe("warn");
    const over = budgetStatus(650, 600, 1);
    expect(over.level).toBe("over");
    expect(over.label).toContain("50,00");
  });
});
