import { z } from "zod";

const uuid = z.string().uuid();
const minutes = (max: number) =>
  z
    .number()
    .int()
    .min(0)
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Zutat ohne Namen.").max(80),
  quantity: z
    .number()
    .positive()
    .max(100000)
    .nullish()
    .transform((v) => v ?? null),
  unit: z
    .string()
    .trim()
    .max(12)
    .nullish()
    .transform((v) => (v ? v : null)),
  note: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type IngredientInput = z.input<typeof ingredientSchema>;

const httpsUrl = (msg: string) =>
  z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\/[^\s]+$/.test(v), msg);

export const recipeInputSchema = z.object({
  id: uuid.optional(),
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(140),
  description: z.string().trim().max(2000).optional().default(""),
  servings: z.number().int().min(1, "Mindestens 1 Portion.").max(50),
  prepMinutes: minutes(1440),
  cookMinutes: minutes(2880),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  steps: z.array(z.string().trim().min(1).max(2000)).max(100).default([]),
  ingredients: z.array(ingredientSchema).max(80, "Höchstens 80 Zutaten.").default([]),
  sourceUrl: httpsUrl("Ungültiger Link."),
  imageUrl: httpsUrl("Ungültige Bildadresse."),
  notes: z.string().trim().max(4000).optional().default(""),
});
export type RecipeInput = z.input<typeof recipeInputSchema>;

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Frühstück",
  lunch: "Mittagessen",
  dinner: "Abendessen",
  snack: "Snack",
};

export const mealEntrySchema = z
  .object({
    id: uuid.optional(),
    date: z.iso.date("Ungültiges Datum"),
    slot: z.enum(MEAL_SLOTS),
    recipeId: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .pipe(uuid.nullable()),
    title: z
      .string()
      .trim()
      .max(140)
      .nullish()
      .transform((v) => (v ? v : null)),
    servings: z.number().int().min(1).max(50),
    notes: z.string().trim().max(1000).optional().default(""),
  })
  .refine((v) => v.recipeId || v.title, { message: "Bitte ein Rezept wählen oder ein Gericht eintragen.", path: ["title"] });
export type MealEntryInput = z.input<typeof mealEntrySchema>;
