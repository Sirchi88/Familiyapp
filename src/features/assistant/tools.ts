import "server-only";

import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import { hasAccess } from "@/lib/modules";
import { parsePlainDate, formatPlainDate } from "@/lib/dates";
import { addDays } from "@/lib/recurrence";
import { loadOccurrences } from "@/features/calendar/data";
import { loadOpenTasks, loadRooms } from "@/features/household/data";
import { loadMealPlan, loadRecipes } from "@/features/meals/data";
import { loadPantry, loadShoppingItems } from "@/features/shopping/data";
import { isLow } from "@/features/shopping/pantry-status";
import { loadBudgetSummary, loadCategories, loadTransactions } from "@/features/finance/data";
import { loadDocuments } from "@/features/documents/data";
import { KIND_LABELS, dueStatus } from "@/features/documents/kinds";
import { loadHomeForecast, loadOutings, loadPlaces } from "@/features/outings/data";
import { PLACE_CATEGORY_LABELS } from "@/features/outings/places";
import { loadContacts } from "@/features/contacts/data";
import { CONTACT_LABELS } from "@/features/contacts/kinds";
import {
  PROPOSAL_MODULE,
  eventToolInput,
  expenseToolInput,
  mealToolInput,
  resolveNames,
  shoppingToolInput,
  summarize,
  taskToolInput,
  toEventPayload,
  type ProposalKind,
} from "./proposals";

export interface ToolSession {
  ctx: FamilyContext;
  conversationId: string;
  today: string;
  /** IDs der in diesem Durchlauf erzeugten Vorschläge */
  proposals: string[];
}

const json = (value: unknown) => JSON.stringify(value);
const can = (ctx: FamilyContext, module: keyof FamilyContext["permissions"], level: "read" | "write" = "read") => hasAccess(ctx.permissions[module], level);

const range = (from: string | undefined, to: string | undefined, today: string, maxDays: number, defaultDays: number) => {
  const start = from ?? today;
  const startDate = parsePlainDate(start);
  let end = to ?? formatPlainDate(addDays(startDate, defaultDays));
  if (end < start) end = start;
  const maxEnd = formatPlainDate(addDays(startDate, maxDays));
  if (end > maxEnd) end = maxEnd;
  return { from: start, to: end };
};

const dateRangeInput = z.object({
  from: z.iso.date().optional().describe("Erster Tag (JJJJ-MM-TT), Standard: heute"),
  to: z.iso.date().optional().describe("Letzter Tag (JJJJ-MM-TT), inklusive"),
});

/**
 * Baut die Werkzeuge für die angemeldete Person. Lese-Werkzeuge nutzen den
 * Supabase-Client der Person – Row Level Security gilt also unverändert.
 * Werkzeuge für Module ohne Recht werden gar nicht erst angeboten.
 */
export function buildTools(s: ToolSession) {
  const { ctx } = s;
  const active = ctx.members.filter((m) => m.is_active);
  const people = active.map((m) => ({ id: m.id, name: m.display_name }));
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const names = (ids: string[]) => ids.map(nameOf);

  const tools = [];

  tools.push(
    betaZodTool({
      name: "get_family",
      description: "Familienmitglieder (Name, Rolle, Geburtstag) und Wohnort der Familie.",
      inputSchema: z.object({}),
      run: async () =>
        json({
          family: ctx.family.name,
          location: ctx.family.location_name,
          members: active.map((m) => ({ name: m.display_name, role: m.role, birthday: m.birthday })),
        }),
    }),
  );

  if (can(ctx, "dashboard")) {
    tools.push(
      betaZodTool({
        name: "get_weather",
        description: "Wettervorhersage der nächsten 7 Tage am Wohnort.",
        inputSchema: z.object({}),
        run: async () => {
          const f = await loadHomeForecast(ctx);
          return f ? json(f) : "Kein Wohnort hinterlegt – Wetter nicht verfügbar (Einstellungen → Wohnort).";
        },
      }),
    );
  }

  if (can(ctx, "calendar")) {
    tools.push(
      betaZodTool({
        name: "get_calendar",
        description: "Termine im Familienkalender für einen Zeitraum (max. 62 Tage). Standard: heute bis in 7 Tagen.",
        inputSchema: dateRangeInput,
        run: async (input) => {
          const r = range(input.from, input.to, s.today, 62, 7);
          const occ = await loadOccurrences(ctx, parsePlainDate(r.from), parsePlainDate(r.to));
          return json({
            range: r,
            events: occ.slice(0, 150).map((o) => ({
              title: o.title,
              date: o.startDate,
              endDate: o.endDate !== o.startDate ? o.endDate : undefined,
              time: o.allDay ? "ganztägig" : `${o.startTime}–${o.endTime}`,
              location: o.location ?? undefined,
              who: names(o.memberIds),
              recurring: o.isRecurring || undefined,
            })),
          });
        },
      }),
    );
  }

  if (can(ctx, "household")) {
    tools.push(
      betaZodTool({
        name: "get_tasks",
        description: "Offene Aufgaben im Haushalt mit Fälligkeit, Zuständigen und Raum; außerdem die Raumnamen.",
        inputSchema: z.object({}),
        run: async () => {
          const [tasks, rooms] = await Promise.all([loadOpenTasks(ctx), loadRooms(ctx)]);
          const roomName = new Map(rooms.map((r) => [r.id, r.name]));
          return json({
            rooms: rooms.map((r) => r.name),
            tasks: tasks.slice(0, 100).map((t) => ({
              title: t.title,
              due: t.due_date,
              overdue: t.due_date !== null && t.due_date < s.today ? true : undefined,
              who: names(t.member_ids),
              room: t.room_id ? roomName.get(t.room_id) : undefined,
              priority: t.priority,
            })),
          });
        },
      }),
    );
  }

  if (can(ctx, "meals")) {
    tools.push(
      betaZodTool({
        name: "get_meal_plan",
        description: "Essensplan für einen Zeitraum (max. 31 Tage). Standard: heute bis in 6 Tagen.",
        inputSchema: dateRangeInput,
        run: async (input) => {
          const r = range(input.from, input.to, s.today, 31, 6);
          const plan = await loadMealPlan(ctx, r.from, r.to);
          return json({ range: r, meals: plan.map((m) => ({ date: m.date, slot: m.slot, title: m.title, cooked: m.cooked || undefined })) });
        },
      }),
      betaZodTool({
        name: "find_recipes",
        description: "Gespeicherte Rezepte der Familie (optional nach Suchbegriff), mit ID für propose_meal.",
        inputSchema: z.object({ query: z.string().max(60).optional() }),
        run: async ({ query }) => {
          const q = query?.trim().toLowerCase();
          const recipes = (await loadRecipes(ctx)).filter(
            (r) => !q || r.title.toLowerCase().includes(q) || r.tags.some((t) => t.toLowerCase().includes(q)) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)),
          );
          return json(
            recipes.slice(0, 30).map((r) => ({
              id: r.id,
              title: r.title,
              tags: r.tags,
              favorite: r.favorite || undefined,
              minutes: (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0) || undefined,
              servings: r.servings,
            })),
          );
        },
      }),
    );
  }

  if (can(ctx, "shopping")) {
    tools.push(
      betaZodTool({
        name: "get_shopping_list",
        description: "Offene Einkaufsliste sowie Vorräte, die knapp werden.",
        inputSchema: z.object({}),
        run: async () => {
          const [items, pantry] = await Promise.all([loadShoppingItems(ctx), loadPantry(ctx)]);
          return json({
            open: items.filter((i) => !i.checked).map((i) => [i.quantity, i.unit, i.name].filter((x) => x !== null && x !== "").join(" ")),
            inCart: items.filter((i) => i.checked).length,
            lowStock: pantry.filter(isLow).map((p) => p.name),
          });
        },
      }),
    );
  }

  if (can(ctx, "finance")) {
    tools.push(
      betaZodTool({
        name: "get_finance_month",
        description: "Einnahmen, Ausgaben, Budget und Ausgaben je Kategorie für einen Monat; außerdem die Kategorienamen.",
        inputSchema: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("JJJJ-MM, Standard: aktueller Monat") }),
        run: async ({ month }) => {
          const m = month ?? s.today.slice(0, 7);
          const [summary, categories, transactions] = await Promise.all([loadBudgetSummary(ctx, m), loadCategories(ctx), loadTransactions(ctx, m)]);
          const byCategory = new Map<string, number>();
          for (const t of transactions) {
            if (t.kind !== "expense") continue;
            const name = categories.find((c) => c.id === t.categoryId)?.name ?? "Ohne Kategorie";
            byCategory.set(name, Math.round(((byCategory.get(name) ?? 0) + t.amount) * 100) / 100);
          }
          return json({
            month: m,
            income: summary.income,
            expense: summary.expense,
            budget: summary.budget,
            expensesByCategory: Object.fromEntries([...byCategory].sort((a, b) => b[1] - a[1])),
            expenseCategories: categories.filter((c) => c.kind === "expense").map((c) => c.name),
          });
        },
      }),
    );
  }

  if (can(ctx, "documents") || ctx.member.role === "caregiver") {
    tools.push(
      betaZodTool({
        name: "get_documents",
        description: "Abgelegte Dokumente (Verträge, Impfpässe, Rechnungen …) mit Fälligkeiten. Dateiinhalte sind nicht enthalten.",
        inputSchema: z.object({ only_due: z.boolean().optional().describe("Nur fällige/bald fällige") }),
        run: async ({ only_due }) => {
          const docs = await loadDocuments(ctx);
          return json(
            docs
              .map((d) => ({ d, due: dueStatus(d, s.today) }))
              .filter(({ due }) => !only_due || (due && due.level !== "later"))
              .slice(0, 80)
              .map(({ d, due }) => ({
                title: d.title,
                kind: KIND_LABELS[d.kind],
                person: d.memberId ? nameOf(d.memberId) : undefined,
                issuer: d.issuer ?? undefined,
                dueDate: d.dueDate ?? undefined,
                dueNote: d.dueNote ?? undefined,
                dueInDays: due?.days,
                amount: d.amount ?? undefined,
                paid: d.kind === "invoice" ? d.paid : undefined,
              })),
          );
        },
      }),
    );
  }

  if (can(ctx, "trips")) {
    tools.push(
      betaZodTool({
        name: "get_outings",
        description: "Geplante Ausflüge, Ausflugsideen und gespeicherte Lieblingsorte (eigene Angaben der Familie).",
        inputSchema: z.object({}),
        run: async () => {
          const [outings, places] = await Promise.all([loadOutings(ctx), loadPlaces(ctx)]);
          const placeName = new Map(places.map((p) => [p.id, p.name]));
          return json({
            planned: outings
              .filter((o) => o.status === "planned" && o.date && o.date >= s.today)
              .map((o) => ({ title: o.title, date: o.date, time: o.startTime ?? undefined, place: o.placeId ? placeName.get(o.placeId) : undefined, packed: `${o.packed}/${o.packTotal}` })),
            ideas: outings.filter((o) => o.status === "idea").map((o) => o.title),
            places: places.slice(0, 60).map((p) => ({
              name: p.name,
              type: PLACE_CATEGORY_LABELS[p.category],
              setting: p.setting,
              driveMinutes: p.driveMinutes ?? undefined,
              minAge: p.minAge ?? undefined,
              costNote: p.costNote ?? undefined,
              openingNote: p.openingNote ?? undefined,
              favorite: p.favorite || undefined,
            })),
          });
        },
      }),
    );
  }

  if (can(ctx, "family")) {
    tools.push(
      betaZodTool({
        name: "get_contacts",
        description: "Wichtige Kontakte der Familie (Ärzte, Kita, Babysitter …) mit Telefonnummern.",
        inputSchema: z.object({ query: z.string().max(60).optional() }),
        run: async ({ query }) => {
          const q = query?.trim().toLowerCase();
          const contacts = (await loadContacts(ctx)).filter(
            (c) => !q || [c.name, c.roleNote ?? "", CONTACT_LABELS[c.kind]].some((x) => x.toLowerCase().includes(q)),
          );
          return json(
            contacts.slice(0, 40).map((c) => ({
              name: c.name,
              kind: CONTACT_LABELS[c.kind],
              role: c.roleNote ?? undefined,
              phone: c.phone ?? undefined,
              mobile: c.mobile ?? undefined,
              email: c.email ?? undefined,
              for: c.memberId ? nameOf(c.memberId) : undefined,
            })),
          );
        },
      }),
    );
  }

  // -------------------------------------------------------------------------
  // Vorschläge – nur anbieten, wenn die Person selbst schreiben darf
  // -------------------------------------------------------------------------

  const propose = async (kind: ProposalKind, payload: unknown) => {
    const summary = summarize(kind, payload, nameOf);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("ai_actions")
      .insert({ family_id: ctx.family.id, conversation_id: s.conversationId, member_id: ctx.member.id, kind, payload: payload as never, summary: summary.slice(0, 400) })
      .select("id")
      .single();
    if (error) throw new Error("Vorschlag konnte nicht gespeichert werden");
    s.proposals.push(data.id);
    return `Vorschlag erstellt (noch NICHT gespeichert): ${summary}. ${ctx.member.display_name} muss ihn unter deiner Antwort mit „Übernehmen“ bestätigen.`;
  };
  const unknownText = (unknown: string[]) => `Unbekannte Person(en): ${unknown.join(", ")}. Bekannt sind: ${people.map((p) => p.name).join(", ")}. Bitte nachfragen.`;
  const writable = (kind: ProposalKind) => can(ctx, PROPOSAL_MODULE[kind], "write");

  if (writable("event")) {
    tools.push(
      betaZodTool({
        name: "propose_event",
        description: "Schlägt einen neuen Termin für den Familienkalender vor. Wird erst nach Bestätigung gespeichert. Prüft Überschneidungen.",
        inputSchema: eventToolInput,
        run: async (input) => {
          const { ids, unknown } = resolveNames(input.member_names, people);
          if (unknown.length) return unknownText(unknown);
          const payload = toEventPayload(input, ids);
          const sameDay = await loadOccurrences(ctx, parsePlainDate(payload.startDate), parsePlainDate(payload.endDate));
          const overlaps = payload.allDay
            ? []
            : sameDay.filter((o) => !o.allDay && o.startDate === payload.startDate && o.startTime < payload.endTime && o.endTime > payload.startTime);
          const result = await propose("event", payload);
          return overlaps.length ? `${result} Achtung, überschneidet sich mit: ${overlaps.map((o) => `${o.title} ${o.startTime}–${o.endTime}`).join("; ")}.` : result;
        },
      }),
    );
  }

  if (writable("task")) {
    tools.push(
      betaZodTool({
        name: "propose_task",
        description: "Schlägt eine neue Haushaltsaufgabe vor. Wird erst nach Bestätigung gespeichert.",
        inputSchema: taskToolInput,
        run: async (input) => {
          const { ids, unknown } = resolveNames(input.assignee_names, people);
          if (unknown.length) return unknownText(unknown);
          let roomId: string | null = null;
          if (input.room_name) {
            const rooms = await loadRooms(ctx);
            roomId = rooms.find((r) => r.name.toLowerCase() === input.room_name!.toLowerCase())?.id ?? null;
          }
          return propose("task", { title: input.title, dueDate: input.due_date ?? null, memberIds: ids, roomId, priority: input.priority ?? "normal" });
        },
      }),
    );
  }

  if (writable("shopping")) {
    tools.push(
      betaZodTool({
        name: "propose_shopping_items",
        description: "Schlägt Artikel für die Einkaufsliste vor. Wird erst nach Bestätigung hinzugefügt.",
        inputSchema: shoppingToolInput,
        run: async (input) => propose("shopping", { items: input.items.map((i) => ({ name: i.name, quantity: i.quantity ?? null, unit: i.unit ?? null })) }),
      }),
    );
  }

  if (writable("meal")) {
    tools.push(
      betaZodTool({
        name: "propose_meal",
        description: "Schlägt ein Gericht für den Essensplan vor (optional mit gespeichertem Rezept). Wird erst nach Bestätigung eingetragen.",
        inputSchema: mealToolInput,
        run: async (input) => {
          let recipeId: string | null = null;
          let servings = input.servings ?? Math.max(1, active.filter((m) => m.role !== "caregiver").length);
          if (input.recipe_id) {
            const recipe = (await loadRecipes(ctx)).find((r) => r.id === input.recipe_id);
            if (!recipe) return "Dieses Rezept gibt es nicht. Bitte find_recipes nutzen oder ohne recipe_id vorschlagen.";
            recipeId = recipe.id;
            servings = input.servings ?? recipe.servings;
          }
          return propose("meal", { date: input.date, slot: input.slot, title: input.title, recipeId, servings });
        },
      }),
    );
  }

  if (writable("expense")) {
    tools.push(
      betaZodTool({
        name: "propose_expense",
        description: "Schlägt eine Ausgabe für das Haushaltsbuch vor. Wird erst nach Bestätigung gebucht.",
        inputSchema: expenseToolInput,
        run: async (input) => {
          let categoryId: string | null = null;
          if (input.category_name) {
            const categories = await loadCategories(ctx);
            categoryId = categories.find((c) => c.kind === "expense" && c.name.toLowerCase() === input.category_name!.toLowerCase())?.id ?? null;
          }
          return propose("expense", { amount: Math.round(input.amount * 100) / 100, date: input.date, description: input.description, categoryId });
        },
      }),
    );
  }

  return tools;
}
