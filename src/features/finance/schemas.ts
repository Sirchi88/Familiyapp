import { z } from "zod";

const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(uuid.nullable());
const date = z.iso.date("Ungültiges Datum");
const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .pipe(date.nullable());
const amount = z
  .number({ error: "Bitte einen Betrag eingeben." })
  .positive("Betrag muss größer als 0 sein.")
  .max(9_999_999, "Betrag ist zu hoch.")
  .transform((v) => Math.round(v * 100) / 100);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const MONEY_KINDS = ["expense", "income"] as const;
export type MoneyKind = (typeof MONEY_KINDS)[number];
export const PAYMENT_INTERVALS = [
  "monthly",
  "quarterly",
  "halfyearly",
  "yearly",
] as const;

export const transactionSchema = z.object({
  id: uuid.optional(),
  date,
  kind: z.enum(MONEY_KINDS),
  amount,
  categoryId: optionalUuid,
  description: z
    .string()
    .trim()
    .min(1, "Bitte eine Beschreibung eingeben.")
    .max(200),
  counterparty: optionalText(120),
  memberId: optionalUuid,
  notes: optionalText(1000),
});
export type TransactionInput = z.input<typeof transactionSchema>;

export const recurringSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80),
  provider: optionalText(80),
  kind: z.enum(MONEY_KINDS),
  amount,
  categoryId: optionalUuid,
  interval: z.enum(PAYMENT_INTERVALS),
  nextDue: date,
  contractEnd: optionalDate,
  noticeDays: z
    .number()
    .int()
    .min(0)
    .max(730)
    .nullish()
    .transform((v) => v ?? null),
  active: z.boolean().default(true),
  notes: optionalText(1000),
});
export type RecurringInput = z.input<typeof recurringSchema>;

export const budgetSchema = z.object({
  categoryId: uuid,
  amount: amount.nullable(),
});
export type BudgetInput = z.input<typeof budgetSchema>;

export const goalSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80),
  targetAmount: amount,
  savedAmount: z
    .number()
    .min(0, "Darf nicht negativ sein.")
    .max(9_999_999)
    .transform((v) => Math.round(v * 100) / 100),
  targetDate: optionalDate,
});
export type GoalInput = z.input<typeof goalSchema>;

export const csvImportSchema = z
  .array(
    z.object({
      date,
      kind: z.enum(MONEY_KINDS),
      amount,
      description: z.string().trim().min(1).max(200),
      counterparty: optionalText(120),
      categoryId: optionalUuid,
      hash: z.string().regex(/^csv:[0-9a-f]{1,40}$/),
    }),
  )
  .min(1, "Keine Buchungen ausgewählt.")
  .max(2000, "Bitte höchstens 2000 Buchungen auf einmal importieren.");
export type CsvImportInput = z.input<typeof csvImportSchema>;

export const shoppingExpenseSchema = z.object({
  amount,
  date,
  storeId: optionalUuid,
});
