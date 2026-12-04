import { z } from "zod";
import { CONTACT_KINDS } from "./kinds";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen.`)
    .nullish()
    .transform((v) => (v ? v : null));
const phone = optionalText(40).pipe(
  z
    .string()
    .regex(/^[0-9+()/ .-]{3,40}$/, "Bitte nur Ziffern, Leerzeichen und + ( ) / - verwenden.")
    .nullable(),
);

export const contactSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(120),
    kind: z.enum(CONTACT_KINDS),
    roleNote: optionalText(120),
    phone,
    mobile: phone,
    email: optionalText(200).pipe(z.email("Ungültige E-Mail-Adresse.").nullable()),
    address: optionalText(200),
    website: optionalText(500).pipe(z.url({ protocol: /^https?$/, error: "Bitte eine gültige Webadresse (https://…) eingeben." }).nullable()),
    notes: optionalText(2000),
    memberId: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .pipe(z.string().uuid().nullable()),
    favorite: z.boolean().default(false),
    shareWithCaregivers: z.boolean().default(false),
  })
  .refine((v) => v.phone || v.mobile || v.email || v.address, { path: ["phone"], message: "Bitte mindestens Telefon, Handy, E-Mail oder Adresse angeben." });
export type ContactInput = z.input<typeof contactSchema>;
