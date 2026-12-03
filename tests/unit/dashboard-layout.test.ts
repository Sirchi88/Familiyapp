import { describe, expect, it } from "vitest";
import { layoutSchema, mergeLayout, moveTile } from "@/features/dashboard/layout";
import { TILE_REGISTRY } from "@/features/dashboard/registry";

describe("mergeLayout", () => {
  it("liefert ohne gespeichertes Layout die Standardreihenfolge", () => {
    const res = mergeLayout(null);
    expect(res.map((t) => t.id)).toEqual(TILE_REGISTRY.map((t) => t.id));
  });

  it("behält gespeicherte Reihenfolge, entfernt Unbekanntes und Duplikate, ergänzt Neues", () => {
    const res = mergeLayout([
      { id: "family", visible: false },
      { id: "gibt-es-nicht", visible: true },
      { id: "weather", visible: true },
      { id: "family", visible: true },
    ]);
    expect(res.slice(0, 2)).toEqual([
      { id: "family", visible: false },
      { id: "weather", visible: true },
    ]);
    expect(res).toHaveLength(TILE_REGISTRY.length);
    expect(new Set(res.map((t) => t.id)).size).toBe(TILE_REGISTRY.length);
  });

  it("ignoriert ungültige Daten", () => {
    expect(mergeLayout({ foo: 1 })).toHaveLength(TILE_REGISTRY.length);
  });
});

describe("moveTile", () => {
  it("verschiebt Kacheln", () => {
    const base = mergeLayout(null);
    const moved = moveTile(base, 0, 2);
    expect(moved[2].id).toBe(base[0].id);
    expect(moved).toHaveLength(base.length);
  });
  it("ignoriert ungültige Indizes", () => {
    const base = mergeLayout(null);
    expect(moveTile(base, -1, 3)).toBe(base);
  });
});

describe("layoutSchema", () => {
  it("lehnt unbekannte Kachel-IDs ab", () => {
    expect(layoutSchema.safeParse([{ id: "hack", visible: true }]).success).toBe(false);
  });
});
