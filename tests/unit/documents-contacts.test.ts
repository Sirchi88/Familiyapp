import { describe, expect, it } from "vitest";
import { checkFile, dueStatus, dueText, formatBytes, isValidStoragePath, safeFileName } from "@/features/documents/kinds";
import { documentSchema } from "@/features/documents/schemas";
import { EMERGENCY_NUMBERS, telHref } from "@/features/contacts/kinds";
import { contactSchema } from "@/features/contacts/schemas";

const FAM = "11111111-2222-3333-4444-555555555555";
const OBJ = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

describe("Fälligkeiten", () => {
  it("ohne Datum keine Erinnerung", () => {
    expect(dueStatus({ kind: "contract", dueDate: null, paid: false }, "2026-12-04")).toBeNull();
  });
  it("bezahlte Rechnungen sind erledigt", () => {
    expect(dueStatus({ kind: "invoice", dueDate: "2026-12-01", paid: true }, "2026-12-04")).toBeNull();
  });
  it("überfällig, heute, bald, später", () => {
    expect(dueStatus({ kind: "invoice", dueDate: "2026-12-01", paid: false }, "2026-12-04")).toEqual({ level: "overdue", days: -3 });
    expect(dueStatus({ kind: "vaccination", dueDate: "2026-12-04", paid: false }, "2026-12-04")?.level).toBe("today");
    expect(dueStatus({ kind: "vaccination", dueDate: "2026-12-18", paid: false }, "2026-12-04")?.level).toBe("soon");
    expect(dueStatus({ kind: "vaccination", dueDate: "2026-12-19", paid: false }, "2026-12-04")?.level).toBe("later");
  });
  it("Ausweise erinnern 90 Tage vorher", () => {
    expect(dueStatus({ kind: "identity", dueDate: "2027-03-01", paid: false }, "2026-12-04")?.level).toBe("soon");
  });
  it("Text", () => {
    expect(dueText("invoice", -1)).toBe("seit 1 Tag überfällig");
    expect(dueText("contract", -3)).toBe("seit 3 Tagen fällig");
    expect(dueText("invoice", 0)).toBe("heute");
    expect(dueText("invoice", 1)).toBe("morgen");
    expect(dueText("invoice", 5)).toBe("in 5 Tagen");
  });
});

describe("Dateien", () => {
  it("prüft Typ und Größe", () => {
    expect(checkFile({ size: 1000, type: "application/pdf" })).toBeNull();
    expect(checkFile({ size: 1000, type: "image/heic" })).toBeNull();
    expect(checkFile({ size: 0, type: "application/pdf" })).toMatch(/leer/);
    expect(checkFile({ size: 21 * 1024 * 1024, type: "application/pdf" })).toMatch(/zu groß/);
    expect(checkFile({ size: 1000, type: "text/html" })).toMatch(/PDF oder Foto/);
  });
  it("macht Dateinamen sicher", () => {
    expect(safeFileName("Impfpass Mia (2026).PDF")).toBe("Impfpass-Mia-2026.pdf");
    expect(safeFileName("Größe Änderung.jpg")).toBe("Grosse-Anderung.jpg");
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("C:\\Users\\x\\scan.png")).toBe("scan.png");
    expect(safeFileName("???.pdf")).toBe("dokument.pdf");
  });
  it("akzeptiert nur Pfade im Familienordner", () => {
    expect(isValidStoragePath(`${FAM}/${OBJ}/vertrag.pdf`, FAM)).toBe(true);
    expect(isValidStoragePath(`${OBJ}/${OBJ}/vertrag.pdf`, FAM)).toBe(false);
    expect(isValidStoragePath(`${FAM}/${OBJ}/../x.pdf`, FAM)).toBe(false);
    expect(isValidStoragePath(`${FAM}/x/vertrag.pdf`, FAM)).toBe(false);
    expect(isValidStoragePath(`${FAM}/${OBJ}/a/b.pdf`, FAM)).toBe(false);
  });
  it("formatiert Größen", () => {
    expect(formatBytes(512)).toMatch(/512/);
    expect(formatBytes(2.5 * 1024 * 1024)).toMatch(/2,5\s?MB/);
  });
});

describe("Dokument-Schema", () => {
  it("leere Felder werden zu null, Betrag gerundet", () => {
    const r = documentSchema.parse({ title: " Rechnung ", kind: "invoice", issuer: "", dueDate: "", amount: 12.345, memberId: "" });
    expect(r).toMatchObject({ title: "Rechnung", issuer: null, dueDate: null, amount: 12.35, memberId: null, paid: false });
    expect(r.file).toBeUndefined();
  });
  it("lehnt ungültige Eingaben ab", () => {
    expect(documentSchema.safeParse({ title: "", kind: "contract" }).success).toBe(false);
    expect(documentSchema.safeParse({ title: "X", kind: "tagebuch" }).success).toBe(false);
    expect(documentSchema.safeParse({ title: "X", kind: "invoice", amount: -1 }).success).toBe(false);
    expect(documentSchema.safeParse({ title: "X", kind: "contract", dueDate: "31.12.2026" }).success).toBe(false);
  });
  it("null bedeutet Datei entfernen", () => {
    expect(documentSchema.parse({ title: "X", kind: "contract", file: null }).file).toBeNull();
  });
});

describe("Kontakte", () => {
  it("tel-Links", () => {
    expect(telHref("08331 / 12 34")).toBe("tel:083311234");
    expect(telHref("+49 170 555")).toBe("tel:+49170555");
  });
  it("Notrufnummern sind fest hinterlegt", () => {
    expect(EMERGENCY_NUMBERS.map((n) => n.number)).toContain("112");
    expect(EMERGENCY_NUMBERS.map((n) => n.number)).toContain("116117");
  });
  it("braucht mindestens einen Kontaktweg", () => {
    expect(contactSchema.safeParse({ name: "Dr. Huber", kind: "doctor" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "Dr. Huber", kind: "doctor", phone: "08331 1234" }).success).toBe(true);
    expect(contactSchema.safeParse({ name: "Kita", kind: "childcare", email: "kita@example.org" }).success).toBe(true);
  });
  it("prüft Telefon, E-Mail und Webseite", () => {
    expect(contactSchema.safeParse({ name: "X", kind: "other", phone: "abc" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "X", kind: "other", email: "keine-mail" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "X", kind: "other", phone: "1234", website: "javascript:alert(1)" }).success).toBe(false);
    expect(contactSchema.parse({ name: "X", kind: "other", phone: "1234", email: "" }).email).toBeNull();
  });
});
