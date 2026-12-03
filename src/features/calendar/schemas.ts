import { z } from "zod";
import { parseRule } from "@/lib/recurrence";

const date = z.iso.date("Ungültiges Datum");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ungültige Uhrzeit");
const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(uuid.nullable());

export const recurrenceRuleSchema = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => {
    if (!v) return true;
    try {
      parseRule(v);
      return /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$/.test(v);
    } catch {
      return false;
    }
  }, "Ungültige Wiederholung");

export const eventInputSchema = z
  .object({
    id: uuid.optional(),
    /** Bei Serien: nur dieses Vorkommen ("single") oder die ganze Serie ("all") */
    scope: z.enum(["single", "all"]).default("all"),
    occurrenceDate: date.optional(),
    title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(140),
    description: z.string().trim().max(4000).optional().default(""),
    location: z.string().trim().max(200).optional().default(""),
    allDay: z.boolean(),
    startDate: date,
    startTime: time.optional().default("09:00"),
    endDate: date,
    endTime: time.optional().default("10:00"),
    categoryId: optionalUuid,
    memberIds: z.array(uuid).max(20).default([]),
    recurrenceRule: recurrenceRuleSchema,
    reminderMinutes: z.array(z.number().int().min(0).max(40320)).max(5).default([]),
    dropoffMemberId: optionalUuid,
    pickupMemberId: optionalUuid,
    ignoreConflicts: z.boolean().default(false),
  })
  .refine((v) => (v.allDay ? v.endDate >= v.startDate : `${v.endDate}T${v.endTime}` > `${v.startDate}T${v.startTime}`), {
    message: "Das Ende muss nach dem Beginn liegen.",
    path: ["endDate"],
  });

export type EventInput = z.input<typeof eventInputSchema>;

export const commentSchema = z.object({
  eventId: uuid,
  body: z.string().trim().min(1, "Bitte einen Kommentar eingeben.").max(2000),
});

export const followUpSchema = z.object({
  eventId: uuid,
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(140),
        dueDate: date.nullable(),
        memberIds: z.array(uuid).max(20).default([]),
      }),
    )
    .min(1, "Bitte mindestens eine Aufgabe auswählen.")
    .max(20),
});

export const icalImportSchema = z.object({
  categoryId: optionalUuid,
  url: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => (v ? v.replace(/^webcal:\/\//i, "https://") : undefined)),
  content: z.string().max(2_000_000).optional(),
});
