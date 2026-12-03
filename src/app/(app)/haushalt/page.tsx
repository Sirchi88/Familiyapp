import type { Metadata } from "next";
import { loadCategories, loadOccurrences } from "@/features/calendar/data";
import { HouseholdPage } from "@/features/household/household-page";
import { loadCompletionHistory, loadOpenTasks, loadRecentlyDone, loadRooms } from "@/features/household/data";
import { addDays } from "@/lib/recurrence";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { hasAccess } from "@/lib/modules";

export const metadata: Metadata = { title: "Haushalt" };

const TABS = ["aufgaben", "raeume", "muell", "verlauf"] as const;

export default async function HaushaltPage({ searchParams }: PageProps<"/haushalt">) {
  const ctx = await requireModuleAccess("household", "read");
  const sp = await searchParams;
  const tab = TABS.find((t) => t === sp.tab) ?? "aufgaben";
  const roomFilter = typeof sp.raum === "string" && /^[0-9a-f-]{36}$/.test(sp.raum) ? sp.raum : null;
  const todayDate = todayIn(ctx.family.timezone);
  const canReadCalendar = hasAccess(ctx.permissions.calendar, "read");

  const [openTasks, doneTasks, rooms, history, categories] = await Promise.all([
    loadOpenTasks(ctx),
    loadRecentlyDone(ctx),
    loadRooms(ctx),
    loadCompletionHistory(ctx),
    canReadCalendar ? loadCategories(ctx) : Promise.resolve([]),
  ]);

  // Müllabfuhr-Termine kommen aus der Kalenderkategorie "waste" (nur mit Kalender-Leserecht)
  const wasteCategory = categories.find((c) => c.key === "waste");
  const waste =
    tab === "muell" && wasteCategory
      ? (await loadOccurrences(ctx, todayDate, addDays(todayDate, 60))).filter((o) => o.categoryId === wasteCategory.id).slice(0, 30)
      : [];

  return (
    <HouseholdPage
      tab={tab}
      roomFilter={roomFilter}
      today={formatPlainDate(todayDate)}
      openTasks={openTasks}
      doneTasks={doneTasks}
      rooms={rooms}
      history={history}
      waste={waste}
      categories={categories}
      canImport={hasAccess(ctx.permissions.calendar, "write")}
    />
  );
}
