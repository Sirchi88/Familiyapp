import { STATES, type StateCode } from "@/lib/holidays";
import { z } from "zod";

const roles = ["admin", "parent", "child", "caregiver"] as const;
const access = ["none", "read", "write"] as const;
export const modules = [
  "dashboard", "calendar", "meals", "shopping", "household", "finance",
  "trips", "family", "documents", "ai", "settings",
] as const;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Ungültige Farbe");
const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.iso.date("Ungültiges Datum").nullable())
  .refine((v) => !v || new Date(v) <= new Date(), "Das Datum liegt in der Zukunft.");

export const createFamilySchema = z.object({
  familyName: z.string().trim().min(1, "Bitte einen Familiennamen eingeben.").max(80),
  displayName: z.string().trim().min(1, "Bitte deinen Namen eingeben.").max(60),
  color,
});

export const joinFamilySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9A-F]{10}$/, "Der Code besteht aus 10 Zeichen (0–9, A–F)."),
  displayName: z.string().trim().max(60).optional().default(""),
});

export const memberSchema = z.object({
  displayName: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(60),
  role: z.enum(roles),
  color,
  birthday: optionalDate,
});

export const familySettingsSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Familiennamen eingeben.").max(80),
  timezone: z.string().min(1).max(64),
  stateCode: z.enum(Object.keys(STATES) as [StateCode, ...StateCode[]], "Bitte ein Bundesland wählen."),
  aiDailyLimit: z.coerce.number("Bitte eine Zahl eingeben.").int("Bitte eine ganze Zahl eingeben.").min(0, "Mindestens 0.").max(1000, "Höchstens 1000."),
});

export const locationSchema = z.object({
  locationName: z.string().trim().min(1).max(120),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export const invitationSchema = z.object({
  role: z.enum(roles),
  memberId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
});

export const rolePermissionSchema = z.object({
  role: z.enum(["parent", "child", "caregiver"]),
  module: z.enum(modules),
  access: z.enum(access),
});

export const memberOverrideSchema = z.object({
  memberId: z.string().uuid(),
  module: z.enum(modules),
  access: z.enum([...access, "inherit"]),
});

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80),
});
