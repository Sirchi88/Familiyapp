import { describe, expect, it } from "vitest";
import { ALL_MODULES, NAV_AREAS, defaultAccess, hasAccess } from "@/lib/modules";

describe("Berechtigungen", () => {
  it("vergleicht Zugriffsstufen korrekt", () => {
    expect(hasAccess("write", "read")).toBe(true);
    expect(hasAccess("read", "write")).toBe(false);
    expect(hasAccess(undefined, "read")).toBe(false);
    expect(hasAccess("none", "none")).toBe(true);
  });

  it("Kinder und Betreuungspersonen sehen keine Finanzen oder Dokumente", () => {
    for (const role of ["child", "caregiver"] as const) {
      expect(defaultAccess(role, "finance")).toBe("none");
      expect(defaultAccess(role, "documents")).toBe("none");
    }
  });

  it("Administratoren haben überall Schreibrecht", () => {
    expect(ALL_MODULES.every((m) => defaultAccess("admin", m) === "write")).toBe(true);
  });

  it("jeder Navigationsbereich ist einem Modul zugeordnet", () => {
    expect(NAV_AREAS.every((a) => ALL_MODULES.includes(a.module))).toBe(true);
  });
});
