import { z } from "zod";
import { recurrenceRuleSchema } from "@/features/calendar/schemas";

const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(uuid.nullable());

export const TASK_KINDS = ["task", "cleaning", "plants", "maintenance", "project"] as const;
export const TASK_PRIORITIES = ["low", "normal", "high"] as const;

export const taskInputSchema = z
  .object({
    id: uuid.optional(),
    title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(140),
    description: z.string().trim().max(4000).optional().default(""),
    kind: z.enum(TASK_KINDS),
    priority: z.enum(TASK_PRIORITIES),
    roomId: optionalUuid,
    dueDate: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .pipe(z.iso.date("Ungültiges Datum").nullable()),
    recurrenceRule: recurrenceRuleSchema,
    memberIds: z.array(uuid).max(20).default([]),
    points: z.number().int().min(0).max(1000).default(0),
  })
  .refine((v) => !v.recurrenceRule || v.dueDate, { message: "Wiederkehrende Aufgaben brauchen ein Fälligkeitsdatum.", path: ["dueDate"] });

export type TaskInput = z.input<typeof taskInputSchema>;

export const ROOM_ICONS = ["home", "cooking-pot", "sofa", "bath", "bed-double", "toy-brick", "warehouse", "car", "flower-2", "shirt", "monitor", "door-open", "trees", "baby"] as const;

export const roomInputSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(40),
  icon: z.enum(ROOM_ICONS),
  notes: z.string().trim().max(2000).optional().default(""),
});

export type RoomInput = z.input<typeof roomInputSchema>;
