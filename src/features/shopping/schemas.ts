import { z } from "zod";
import { PRODUCT_CATEGORIES } from "@/lib/product-categories";

const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(uuid.nullable());
const quantity = z
  .number()
  .positive("Menge muss größer als 0 sein.")
  .max(100000)
  .nullish()
  .transform((v) => v ?? null);
const unit = z
  .string()
  .trim()
  .max(12)
  .nullish()
  .transform((v) => (v ? v : null));
const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(z.iso.date("Ungültiges Datum").nullable());

export const itemInputSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Artikel eingeben.").max(80),
  category: z.enum(PRODUCT_CATEGORIES),
  quantity,
  unit,
  storeId: optionalUuid,
  note: z.string().trim().max(200).optional().default(""),
});
export type ItemInput = z.input<typeof itemInputSchema>;

/** Mehrere Artikel auf einmal (aus Essensplan, Rezept oder Vorrat). */
export const bulkItemsSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      category: z.enum(PRODUCT_CATEGORIES).optional(),
      quantity,
      unit,
      note: z.string().trim().max(200).optional().default(""),
      storeId: optionalUuid,
      sourceMealId: optionalUuid,
      sourceRecipeId: optionalUuid,
    }),
  )
  .min(1, "Keine Artikel ausgewählt.")
  .max(150);
export type BulkItemsInput = z.input<typeof bulkItemsSchema>;

export const storeInputSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type StoreInput = z.input<typeof storeInputSchema>;

export const PANTRY_LOCATIONS = ["fridge", "freezer", "pantry", "cellar", "other"] as const;
export type PantryLocation = (typeof PANTRY_LOCATIONS)[number];
export const LOCATION_LABELS: Record<PantryLocation, string> = {
  fridge: "Kühlschrank",
  freezer: "Gefrierschrank",
  pantry: "Vorratsschrank",
  cellar: "Keller",
  other: "Sonstiges",
};

export const pantryInputSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80),
  category: z.enum(PRODUCT_CATEGORIES),
  location: z.enum(PANTRY_LOCATIONS),
  quantity: z
    .number()
    .min(0)
    .max(100000)
    .nullish()
    .transform((v) => v ?? null),
  unit,
  minQuantity: z
    .number()
    .min(0)
    .max(100000)
    .nullish()
    .transform((v) => v ?? null),
  bestBefore: optionalDate,
  notes: z.string().trim().max(500).optional().default(""),
});
export type PantryInput = z.input<typeof pantryInputSchema>;

/** Bekannte Märkte zur Schnellauswahl (werden erst auf Klick angelegt). */
export const COMMON_STORES: { name: string; color: string }[] = [
  { name: "Aldi", color: "#1d4ed8" },
  { name: "Lidl", color: "#ca8a04" },
  { name: "Penny", color: "#dc2626" },
  { name: "Kaufland", color: "#b91c1c" },
  { name: "Rewe", color: "#be123c" },
  { name: "Edeka", color: "#facc15" },
  { name: "Netto", color: "#eab308" },
  { name: "dm", color: "#0369a1" },
  { name: "Rossmann", color: "#e11d48" },
  { name: "Wochenmarkt", color: "#16a34a" },
];
