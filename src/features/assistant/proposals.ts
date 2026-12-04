/**
 * Vorschläge des KI-Assistenten. Der Assistent ändert nie selbst Daten:
 * Er erzeugt einen Vorschlag, die Person bestätigt ihn, erst dann wird er über
 * die normalen, geprüften Server-Aktionen (mit den Rechten der Person) gespeichert.
 */
import { z } from "zod";
import type { AppModule } from "@/lib/modules";
import { formatEuro } from "@/lib/money";

export const PROPOSAL_KINDS = ["event", "task", "shopping", "meal", "expense"] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

/** Für jede Art von Vorschlag nötiges Schreibrecht */
export const PROPOSAL_MODULE: Record<ProposalKind, AppModule> = {
  event: "calendar",
  task: "household",
  shopping: "shopping",
  meal: "meals",
  expense: "finance",
};

export const PROPOSAL_LABELS: Record<ProposalKind, string> = {
  event: "Termin",
  task: "Aufgabe",
  shopping: "Einkaufsliste",
  meal: "Essensplan",
  expense: "Ausgabe",
};

const date = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = (max: number) => z.string().trim().max(max);

// ---------------------------------------------------------------------------
// Eingaben der Werkzeuge (so, wie das Modell sie liefert)
// ---------------------------------------------------------------------------

export const eventToolInput = z.object({
  title: text(140).min(1).describe("Kurzer Titel, z. B. „Zahnarzt Mia“"),
  date: date.describe("Datum im Format JJJJ-MM-TT"),
  start_time: time.optional().describe("Beginn HH:MM; weglassen für ganztägig"),
  end_time: time.optional().describe("Ende HH:MM; Standard: 1 Stunde nach Beginn"),
  end_date: date.optional().describe("Nur für mehrtägige ganztägige Termine"),
  location: text(200).optional(),
  notes: text(1000).optional(),
  member_names: z.array(text(60)).max(10).optional().describe("Vornamen der beteiligten Familienmitglieder"),
});

export const taskToolInput = z.object({
  title: text(140).min(1),
  due_date: date.optional().describe("Fällig am JJJJ-MM-TT"),
  assignee_names: z.array(text(60)).max(10).optional().describe("Vornamen der zuständigen Personen"),
  room_name: text(60).optional().describe("Raum, falls passend (Name wie in get_tasks)"),
  priority: z.enum(["low", "normal", "high"]).optional(),
});

export const shoppingToolInput = z.object({
  items: z
    .array(
      z.object({
        name: text(80).min(1).describe("Artikel, z. B. „Milch“"),
        quantity: z.number().positive().max(100000).optional(),
        unit: text(12).optional().describe("z. B. l, kg, Stk, Pck"),
      }),
    )
    .min(1)
    .max(40),
});

export const mealToolInput = z.object({
  date,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: text(140).min(1).describe("Gericht"),
  recipe_id: z.string().uuid().optional().describe("ID aus find_recipes, falls ein gespeichertes Rezept passt"),
  servings: z.number().int().min(1).max(50).optional(),
});

export const expenseToolInput = z.object({
  amount: z.number().positive().max(9_999_999).describe("Betrag in Euro"),
  date,
  description: text(200).min(1),
  category_name: text(60).optional().describe("Kategorie wie in get_finance_month, z. B. „Lebensmittel“"),
});

// ---------------------------------------------------------------------------
// Gespeicherte Nutzdaten (bereits auf IDs aufgelöst)
// ---------------------------------------------------------------------------

export const eventPayload = z.object({
  title: z.string(),
  description: z.string(),
  location: z.string(),
  allDay: z.boolean(),
  startDate: date,
  startTime: time,
  endDate: date,
  endTime: time,
  memberIds: z.array(z.string().uuid()),
});
export const taskPayload = z.object({
  title: z.string(),
  dueDate: date.nullable(),
  memberIds: z.array(z.string().uuid()),
  roomId: z.string().uuid().nullable(),
  priority: z.enum(["low", "normal", "high"]),
});
export const shoppingPayload = z.object({
  items: z.array(z.object({ name: z.string(), quantity: z.number().nullable(), unit: z.string().nullable() })),
});
export const mealPayload = z.object({
  date,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: z.string(),
  recipeId: z.string().uuid().nullable(),
  servings: z.number().int(),
});
export const expensePayload = z.object({
  amount: z.number(),
  date,
  description: z.string(),
  categoryId: z.string().uuid().nullable(),
});

export const PAYLOAD_SCHEMAS = {
  event: eventPayload,
  task: taskPayload,
  shopping: shoppingPayload,
  meal: mealPayload,
  expense: expensePayload,
} as const;

export type EventPayload = z.infer<typeof eventPayload>;
export type TaskPayload = z.infer<typeof taskPayload>;
export type ShoppingPayload = z.infer<typeof shoppingPayload>;
export type MealPayload = z.infer<typeof mealPayload>;
export type ExpensePayload = z.infer<typeof expensePayload>;

// ---------------------------------------------------------------------------
// Namen → IDs (Groß-/Kleinschreibung egal, auch nur der Vorname)
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().toLocaleLowerCase("de").normalize("NFC");

export function resolveNames(names: string[] | undefined, people: { id: string; name: string }[]): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  for (const raw of names ?? []) {
    const n = norm(raw);
    const hit = people.find((p) => norm(p.name) === n) ?? people.find((p) => norm(p.name).split(/\s+/)[0] === n.split(/\s+/)[0]);
    if (hit) {
      if (!ids.includes(hit.id)) ids.push(hit.id);
    } else unknown.push(raw);
  }
  return { ids, unknown };
}

export function addHour(timeValue: string) {
  const [h, m] = timeValue.split(":").map(Number);
  return h >= 23 ? "23:59" : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function toEventPayload(input: z.infer<typeof eventToolInput>, memberIds: string[]): EventPayload {
  const allDay = !input.start_time;
  const startTime = input.start_time ?? "09:00";
  const endTime = allDay ? "10:00" : input.end_time && input.end_time > startTime ? input.end_time : addHour(startTime);
  return {
    title: input.title,
    description: input.notes ?? "",
    location: input.location ?? "",
    allDay,
    startDate: input.date,
    startTime,
    endDate: allDay && input.end_date && input.end_date >= input.date ? input.end_date : input.date,
    endTime,
    memberIds,
  };
}

// ---------------------------------------------------------------------------
// Lesbare Zusammenfassung für die Bestätigungskarte
// ---------------------------------------------------------------------------

const dayFmt = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const dayText = (iso: string) => dayFmt.format(new Date(`${iso}T12:00:00Z`));
const SLOT_TEXT = { breakfast: "Frühstück", lunch: "Mittagessen", dinner: "Abendessen", snack: "Snack" } as const;
const joinNames = (names: string[]) => (names.length ? ` · ${names.join(", ")}` : "");

export function summarize(kind: ProposalKind, payload: unknown, nameOf: (id: string) => string = (id) => id): string {
  switch (kind) {
    case "event": {
      const p = eventPayload.parse(payload);
      const when = p.allDay
        ? p.endDate !== p.startDate
          ? `${dayText(p.startDate)} – ${dayText(p.endDate)}`
          : `${dayText(p.startDate)}, ganztägig`
        : `${dayText(p.startDate)}, ${p.startTime}–${p.endTime} Uhr`;
      return `${p.title} · ${when}${p.location ? ` · ${p.location}` : ""}${joinNames(p.memberIds.map(nameOf))}`;
    }
    case "task": {
      const p = taskPayload.parse(payload);
      return `${p.title}${p.dueDate ? ` · fällig ${dayText(p.dueDate)}` : ""}${joinNames(p.memberIds.map(nameOf))}`;
    }
    case "shopping": {
      const p = shoppingPayload.parse(payload);
      return p.items.map((i) => [i.quantity?.toLocaleString("de-DE"), i.unit, i.name].filter(Boolean).join(" ")).join(", ");
    }
    case "meal": {
      const p = mealPayload.parse(payload);
      return `${SLOT_TEXT[p.slot]} ${dayText(p.date)}: ${p.title}`;
    }
    case "expense": {
      const p = expensePayload.parse(payload);
      return `${formatEuro(p.amount)} · ${p.description} · ${dayText(p.date)}`;
    }
  }
}
