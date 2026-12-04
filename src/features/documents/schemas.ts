import { z } from "zod";
import { DOCUMENT_KINDS } from "./kinds";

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

export const fileSchema = z
  .object({
    path: z.string().max(400),
    name: z.string().trim().min(1).max(200),
    type: z.string().max(100),
    size: z.number().int().positive().max(20 * 1024 * 1024),
  })
  .nullable();

export const documentSchema = z.object({
  id: uuid.optional(),
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(140),
  kind: z.enum(DOCUMENT_KINDS),
  memberId: optionalUuid,
  issuer: optionalText(120),
  documentDate: optionalDate,
  dueDate: optionalDate,
  dueNote: optionalText(140),
  amount: z
    .number()
    .positive("Betrag muss größer als 0 sein.")
    .max(9_999_999)
    .nullish()
    .transform((v) => (v ? Math.round(v * 100) / 100 : null)),
  paid: z.boolean().default(false),
  recurringId: optionalUuid,
  notes: optionalText(4000),
  shareWithCaregivers: z.boolean().default(false),
  /** undefined = Datei unverändert, null = Datei entfernen */
  file: fileSchema.optional(),
});
export type DocumentInput = z.input<typeof documentSchema>;
