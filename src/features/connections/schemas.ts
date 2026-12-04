import { z } from "zod";

const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(z.string().uuid("Unbekannte Kategorie.").nullable());

export const subscriptionSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(60, "Höchstens 60 Zeichen."),
  url: z
    .string()
    .trim()
    .max(1000, "Die Adresse ist zu lang.")
    .transform((v) => v.replace(/^webcal:\/\//i, "https://"))
    .refine((v) => /^https:\/\/[^\s]+$/i.test(v), "Bitte eine gültige https- oder webcal-Adresse eingeben."),
  categoryId: optionalUuid,
});
export type SubscriptionInput = z.input<typeof subscriptionSchema>;

export const SHARE_KINDS = ["calendar_feed", "display"] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

export const shareLinkSchema = z.object({
  kind: z.enum(SHARE_KINDS),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(60, "Höchstens 60 Zeichen."),
});

/** Abos werden höchstens so oft automatisch abgeglichen */
export const SUBSCRIPTION_SYNC_INTERVAL_MS = 3 * 60 * 60_000;

export function isSyncDue(lastSyncedAt: string | null, now = new Date()) {
  return !lastSyncedAt || now.getTime() - new Date(lastSyncedAt).getTime() >= SUBSCRIPTION_SYNC_INTERVAL_MS;
}

/** Erkennt die geheime iCal-Adresse eines Google-Kalenders */
export const isGoogleCalendarUrl = (url: string) => /^https:\/\/calendar\.google\.com\/calendar\/ical\//i.test(url);
