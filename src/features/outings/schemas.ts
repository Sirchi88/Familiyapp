import { z } from "zod";
import { PLACE_CATEGORIES, PLACE_SETTINGS } from "./places";

const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(uuid.nullable());
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen.`)
    .nullish()
    .transform((v) => (v ? v : null));
const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(z.iso.date("Ungültiges Datum").nullable());
const optionalTime = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ungültige Uhrzeit").nullable());

export const placeSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(120),
  category: z.enum(PLACE_CATEGORIES),
  setting: z.enum(PLACE_SETTINGS),
  address: optionalText(200),
  website: optionalText(500).pipe(z.url({ protocol: /^https?$/, error: "Bitte eine gültige Webadresse (https://…) eingeben." }).nullable()),
  distanceKm: z.number().min(0).max(9999).nullish().transform((v) => (v === undefined || v === null ? null : Math.round(v * 10) / 10)),
  driveMinutes: z.number().int().min(0).max(1440).nullish().transform((v) => v ?? null),
  minAge: z.number().int().min(0).max(18).nullish().transform((v) => v ?? null),
  costNote: optionalText(200),
  openingNote: optionalText(300),
  notes: optionalText(2000),
  favorite: z.boolean().default(false),
});
export type PlaceInput = z.input<typeof placeSchema>;

export const OUTING_STATUSES = ["idea", "planned", "done", "cancelled"] as const;
export type OutingStatus = (typeof OUTING_STATUSES)[number];

export const outingSchema = z
  .object({
    id: uuid.optional(),
    placeId: optionalUuid,
    title: z.string().trim().max(140).optional().default(""),
    date: optionalDate,
    startTime: optionalTime,
    endTime: optionalTime,
    status: z.enum(["idea", "planned"]),
    participantIds: z.array(uuid).max(30).default([]),
    notes: optionalText(2000),
    addToCalendar: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.status === "planned" && !v.date) ctx.addIssue({ code: "custom", path: ["date"], message: "Für einen geplanten Ausflug bitte ein Datum wählen." });
    if (v.startTime && v.endTime && v.endTime < v.startTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Ende liegt vor dem Beginn." });
    if (!v.title && !v.placeId) ctx.addIssue({ code: "custom", path: ["title"], message: "Bitte einen Ort wählen oder einen Titel eingeben." });
  });
export type OutingInput = z.input<typeof outingSchema>;

export const completeSchema = z.object({
  id: uuid,
  rating: z.number().int().min(1).max(5).nullish().transform((v) => v ?? null),
  memory: optionalText(2000),
  cost: z.number().positive("Betrag muss größer als 0 sein.").max(99999).nullish().transform((v) => (v ? Math.round(v * 100) / 100 : null)),
});
export type CompleteInput = z.input<typeof completeSchema>;

export const templateSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(60),
  autoApply: z.boolean().default(false),
  items: z.array(z.string().trim().min(1).max(80)).max(100, "Höchstens 100 Einträge."),
});
export type TemplateInput = z.input<typeof templateSchema>;
