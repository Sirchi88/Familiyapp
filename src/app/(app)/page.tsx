import type { Metadata } from "next";
import { Dashboard } from "@/features/dashboard/dashboard";
import { mergeLayout } from "@/features/dashboard/layout";
import type { SetupStep } from "@/features/dashboard/tiles/setup-tile";
import { loadCategories, loadOccurrences } from "@/features/calendar/data";
import { loadOpenTasks, loadRooms } from "@/features/household/data";
import { loadMealPlan } from "@/features/meals/data";
import { loadPantry, loadShoppingItems } from "@/features/shopping/data";
import { expiryStatus, isLow } from "@/features/shopping/pantry-status";
import { loadBudgetSummary } from "@/features/finance/data";
import { loadDocuments } from "@/features/documents/data";
import { dueStatus } from "@/features/documents/kinds";
import { loadHomeForecast, loadOutings, loadPlaces } from "@/features/outings/data";
import { PLACE_CATEGORY_EMOJI } from "@/features/outings/places";
import { weatherHint } from "@/features/outings/weather-advice";
import { monthLabel, monthRange } from "@/features/finance/contracts";
import { getFamilyContext } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { addDays } from "@/lib/recurrence";
import { hasAccess } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Übersicht" };

export default async function DashboardPage() {
  const ctx = await getFamilyContext();
  const supabase = await createClient();

  const { data: stored } = await supabase
    .from("dashboard_layouts")
    .select("tiles")
    .eq("family_id", ctx.family.id)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  const active = ctx.members.filter((m) => m.is_active);
  const canManageFamily = hasAccess(ctx.permissions.family, "write");
  const canEditSettings = hasAccess(ctx.permissions.settings, "write");

  // Einrichtungsschritte aus echten Daten ableiten
  const steps: SetupStep[] = [];
  if (canEditSettings) {
    steps.push({ key: "location", label: "Wohnort für Wetter festlegen", done: ctx.family.latitude !== null, href: "/einstellungen#wohnort" });
  }
  if (canManageFamily) {
    steps.push({ key: "members", label: "Familienmitglieder hinzufügen", done: active.length > 1, href: "/familie" });
    steps.push({ key: "accounts", label: "Partner/in einladen", done: active.filter((m) => m.user_id).length > 1, href: "/familie#einladungen" });
  }
  steps.push({ key: "birthdays", label: "Geburtstage eintragen", done: active.some((m) => m.birthday), href: "/familie" });

  // Kacheldaten nur laden, wenn das jeweilige Modul lesbar ist
  const todayDate = todayIn(ctx.family.timezone);
  const today = formatPlainDate(todayDate);
  const month = today.slice(0, 7);
  const [events, tasks, meals, shopping, budget, activities, reminders] = await Promise.all([
    hasAccess(ctx.permissions.calendar, "read")
      ? Promise.all([loadOccurrences(ctx, todayDate, addDays(todayDate, 7)), loadCategories(ctx)]).then(([occurrences, categories]) => ({
          today,
          occurrences: occurrences.filter((o) => o.endDate >= today).slice(0, 40),
          categoryColors: categories.map((c) => [c.id, c.color] as [string, string]),
        }))
      : null,
    hasAccess(ctx.permissions.household, "read")
      ? Promise.all([loadOpenTasks(ctx), loadRooms(ctx)]).then(([open, rooms]) => ({
          today,
          tasks: open
            .filter((t) => t.due_date !== null && t.due_date <= today)
            .sort((a, b) => a.due_date!.localeCompare(b.due_date!)),
          rooms: rooms.map((r) => [r.id, r.name] as [string, string]),
        }))
      : null,
    hasAccess(ctx.permissions.meals, "read")
      ? loadMealPlan(ctx, today, formatPlainDate(addDays(todayDate, 6))).then((entries) => ({
          today,
          entries: entries.map(({ id, date, slot, title, recipeId, cooked }) => ({ id, date, slot, title, recipeId, cooked })),
        }))
      : null,
    hasAccess(ctx.permissions.shopping, "read")
      ? Promise.all([loadShoppingItems(ctx), loadPantry(ctx)]).then(([items, pantry]) => ({
          open: items.filter((i) => !i.checked).map(({ id, name, quantity, unit }) => ({ id, name, quantity, unit })),
          inCart: items.filter((i) => i.checked).length,
          low: pantry.filter(isLow).length,
          expiring: pantry.filter((p) => expiryStatus(p.bestBefore, today) !== null).length,
        }))
      : null,
    hasAccess(ctx.permissions.finance, "read")
      ? loadBudgetSummary(ctx, month).then((s) => ({
          monthLabel: monthLabel(month, { month: "long" }),
          monthProgress: Number(today.slice(8, 10)) / Number(monthRange(month).to.slice(8, 10)),
          expense: s.expense,
          income: s.income,
          budget: s.budget,
        }))
      : null,
    hasAccess(ctx.permissions.trips, "read")
      ? Promise.all([loadOutings(ctx), loadPlaces(ctx), loadHomeForecast(ctx)]).then(([outings, places, forecast]) => {
          const placeById = new Map(places.map((p) => [p.id, p]));
          return {
            today,
            ideas: outings.filter((o) => o.status === "idea").length,
            upcoming: outings
              .filter((o) => o.status === "planned" && o.date !== null && o.date >= today)
              .slice(0, 3)
              .map((o) => {
                const place = o.placeId ? placeById.get(o.placeId) : undefined;
                const w = forecast?.days.find((d) => d.date === o.date);
                return {
                  id: o.id,
                  title: o.title,
                  date: o.date!,
                  startTime: o.startTime,
                  emoji: place ? PLACE_CATEGORY_EMOJI[place.category] : "📍",
                  packed: o.packed,
                  packTotal: o.packTotal,
                  weatherIcon: w?.icon ?? null,
                  hint: w ? weatherHint(w, place?.setting ?? null) : null,
                };
              }),
          };
        })
      : null,
    hasAccess(ctx.permissions.documents, "read")
      ? loadDocuments(ctx).then((docs) => ({
          total: docs.length,
          due: docs
            .map((d) => ({ d, s: dueStatus(d, today) }))
            .filter((x): x is { d: typeof x.d; s: NonNullable<typeof x.s> } => x.s !== null && x.s.level !== "later")
            .sort((a, b) => a.s.days - b.s.days)
            .map(({ d, s }) => ({ id: d.id, title: d.title, kind: d.kind, days: s.days, level: s.level, note: d.dueNote, amount: d.kind === "invoice" ? d.amount : null })),
        }))
      : null,
  ]);

  return <Dashboard initialLayout={mergeLayout(stored?.tiles)} setupSteps={steps} events={events} tasks={tasks} meals={meals} shopping={shopping} budget={budget} activities={activities} reminders={reminders} />;
}
