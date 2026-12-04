import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatQuantity, mergeQuantities, normalizeQuantity, parseIngredient, scale } from "@/lib/quantities";
import { guessCategory } from "@/lib/product-categories";
import { extractRecipe, parseDuration } from "@/lib/recipe-import";

describe("parseIngredient", () => {
  it.each([
    ["200 g Mehl", { quantity: 200, unit: "g", name: "Mehl", note: null }],
    ["1,5 kg Kartoffeln", { quantity: 1500, unit: "g", name: "Kartoffeln", note: null }],
    ["1 1/2 EL Zucker", { quantity: 1.5, unit: "EL", name: "Zucker", note: null }],
    ["½ TL Salz", { quantity: 0.5, unit: "TL", name: "Salz", note: null }],
    ["2-3 Karotten", { quantity: 3, unit: null, name: "Karotten", note: null }],
    ["1 Dose (400 g) Tomaten", { quantity: 1, unit: "Dose", name: "Tomaten", note: "400 g" }],
    ["3 Eier", { quantity: 3, unit: null, name: "Eier", note: null }],
    ["200g Bergkäse, gerieben", { quantity: 200, unit: "g", name: "Bergkäse", note: "gerieben" }],
    ["0,5 l Milch", { quantity: 500, unit: "ml", name: "Milch", note: null }],
    ["Salz und Pfeffer", { quantity: null, unit: null, name: "Salz und Pfeffer", note: null }],
    ["etwas Öl", { quantity: null, unit: null, name: "Öl", note: null }],
    ["1 Prise Muskat", { quantity: 1, unit: "Prise", name: "Muskat", note: null }],
    ["2 Zehen Knoblauch", { quantity: 2, unit: "Zehe", name: "Knoblauch", note: null }],
  ])("%s", (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected);
  });

  it("verwechselt Wörter nicht mit Einheiten", () => {
    expect(parseIngredient("1 Glasnudeln").name).toBe("Glasnudeln");
    expect(parseIngredient("Glas Gurken").unit).toBeNull();
  });
});

describe("Mengen", () => {
  it("normalisiert und formatiert", () => {
    expect(normalizeQuantity(2, "kg")).toEqual({ quantity: 2000, unit: "g" });
    expect(normalizeQuantity(1, "Päckchen")).toEqual({ quantity: 1, unit: "Pck" });
    expect(normalizeQuantity(1, "Schale")).toEqual({ quantity: 1, unit: "Schale" });
    expect(formatQuantity(1500, "g")).toBe("1,5 kg");
    expect(formatQuantity(250, "g")).toBe("250 g");
    expect(formatQuantity(0.5, "TL")).toBe("½ TL");
    expect(formatQuantity(1.5, null)).toBe("1½");
    expect(formatQuantity(null, null)).toBe("");
  });
  it("skaliert und führt zusammen", () => {
    expect(scale(200, 1.5)).toBe(300);
    expect(scale(null, 2)).toBeNull();
    const merged = mergeQuantities([
      { name: "Mehl", quantity: 200, unit: "g" },
      { name: "mehl ", quantity: 300, unit: "g" },
      { name: "Mehl", quantity: 1, unit: "Pck" },
      { name: "Salz", quantity: null, unit: null },
      { name: "Salz", quantity: null, unit: null },
    ]);
    expect(merged).toEqual([
      { name: "Mehl", quantity: 500, unit: "g" },
      { name: "Mehl", quantity: 1, unit: "Pck" },
      { name: "Salz", quantity: null, unit: null },
    ]);
  });
});

describe("guessCategory", () => {
  it.each([
    ["Bananen", "produce"],
    ["Vollmilch", "dairy"],
    ["Kokosmilch", "canned"],
    ["Erdnussbutter", "breakfast"],
    ["Reis", "staples"],
    ["Spaghetti", "staples"],
    ["Mineralwasser", "drinks"],
    ["Wassermelone", "produce"],
    ["Orangensaft", "drinks"],
    ["Tomatenmark", "canned"],
    ["Erdbeermarmelade", "breakfast"],
    ["TK Erbsen", "frozen"],
    ["Klopapier", "drugstore"],
    ["Spülmaschinentabs", "household"],
    ["Hackfleisch", "meat"],
    ["Brezen", "bakery"],
    ["Mehl", "baking"],
    ["Eier", "dairy"],
    ["Windeln", "baby"],
    ["Geschenkpapier", "other"],
  ])("%s → %s", (name, cat) => {
    expect(guessCategory(name)).toBe(cat);
  });
});

describe("Rezeptimport (JSON-LD)", () => {
  const html = readFileSync("tests/fixtures/recipe-page.html", "utf8");
  it("liest Rezeptdaten aus @graph", () => {
    const r = extractRecipe(html, "https://rezepte.example.com/spaetzle")!;
    expect(r.title).toBe("Käsespätzle & Röstzwiebeln");
    expect(r.servings).toBe(4);
    expect(r.prepMinutes).toBe(20);
    expect(r.cookMinutes).toBe(40);
    expect(r.imageUrl).toBe("https://img.example.com/spaetzle.jpg");
    expect(r.tags).toEqual(["Hauptgericht", "vegetarisch", "Allgäu"]);
    expect(r.steps).toEqual(["Teig rühren, bis er Blasen wirft.", "Fertigstellen:", "Spätzle schaben und mit Käse schichten."]);
    expect(r.ingredients).toHaveLength(7);
    expect(r.ingredients[3]).toEqual({ quantity: 200, unit: "g", name: "Bergkäse", note: "gerieben" });
  });
  it("liefert null ohne Rezeptdaten", () => {
    expect(extractRecipe("<html><body>Kein Rezept</body></html>", "https://x.example.com")).toBeNull();
  });
  it("parst Dauern", () => {
    expect(parseDuration("PT1H30M")).toBe(90);
    expect(parseDuration("P0DT0H45M")).toBe(45);
    expect(parseDuration("PT0M")).toBeNull();
    expect(parseDuration("30 Minuten")).toBeNull();
  });
});

import { computeShoppingNeeds, pantryCoverage, type PlannedMeal } from "@/features/meals/planning";
import { expiryStatus, isLow } from "@/features/shopping/pantry-status";

describe("Essensplan → Einkauf (Prozess A)", () => {
  const meal = (id: string, servings: number, cooked = false): PlannedMeal => ({
    entryId: id,
    recipeId: "r1",
    recipeTitle: "Bolognese",
    recipeServings: 4,
    servings,
    cooked,
    ingredients: [
      { name: "Spaghetti", quantity: 500, unit: "g" },
      { name: "Hackfleisch", quantity: 400, unit: "g" },
      { name: "Salz", quantity: null, unit: null },
      { name: "Zwiebel", quantity: 1, unit: null },
    ],
  });

  it("skaliert Portionen, summiert und zieht Vorrat ab", () => {
    const needs = computeShoppingNeeds([meal("a", 4), meal("b", 2), meal("c", 4, true)], [
      { name: "Spaghetti", quantity: 300, unit: "g" },
      { name: "spaghetti", quantity: 1000, unit: "g" },
      { name: "Zwiebel", quantity: 5, unit: null },
      { name: "Salz", quantity: null, unit: null },
    ]);
    const by = Object.fromEntries(needs.map((n) => [n.name, n]));
    expect(by.Spaghetti).toMatchObject({ required: 750, inStock: 1300, toBuy: null, covered: true });
    expect(by.Hackfleisch).toMatchObject({ required: 600, inStock: null, toBuy: 600, covered: false });
    expect(by.Zwiebel).toMatchObject({ required: 1.5, toBuy: null, covered: true });
    expect(by.Salz).toMatchObject({ basic: true, covered: true });
    expect(needs[0].name).toBe("Hackfleisch"); // Ungedecktes zuerst
  });

  it("berechnet Teilmengen", () => {
    const [n] = computeShoppingNeeds([{ ...meal("a", 4), ingredients: [{ name: "Mehl", quantity: 500, unit: "g" }] }], [{ name: "Mehl", quantity: 200, unit: "g" }]);
    expect(n).toMatchObject({ toBuy: 300, inStock: 200, covered: false });
  });

  it("zählt vorrätige Zutaten ohne Grundzutaten", () => {
    expect(pantryCoverage(meal("a", 4).ingredients, [{ name: "Spaghetti", quantity: 100, unit: "g" }, { name: "Zwiebel", quantity: 0, unit: null }])).toEqual({ have: 1, total: 3 });
  });
});

describe("Vorratsstatus", () => {
  it("erkennt Ablauf und knappe Vorräte", () => {
    expect(expiryStatus("2026-12-01", "2026-12-04")).toBe("expired");
    expect(expiryStatus("2026-12-07", "2026-12-04")).toBe("soon");
    expect(expiryStatus("2026-12-08", "2026-12-04")).toBeNull();
    expect(expiryStatus(null, "2026-12-04")).toBeNull();
    expect(isLow({ quantity: 1, minQuantity: 2 })).toBe(true);
    expect(isLow({ quantity: null, minQuantity: 2 })).toBe(true);
    expect(isLow({ quantity: 3, minQuantity: 2 })).toBe(false);
    expect(isLow({ quantity: 0, minQuantity: null })).toBe(false);
  });
});
