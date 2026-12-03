import type { Metadata } from "next";
import { CalendarPage } from "@/features/calendar/calendar-page";
import { loadCategories, loadEventRecords } from "@/features/calendar/data";
import { expandEvents } from "@/features/calendar/occurrences";
import { fetchSchoolHolidays } from "@/features/calendar/school-holidays";
import { parseView, viewRange } from "@/features/calendar/view-utils";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, parsePlainDate, todayIn } from "@/lib/dates";
import { STATES, holidaysInRange, type StateCode } from "@/lib/holidays";
import { utcToZoned } from "@/lib/timezone";

export const metadata: Metadata = { title: "Kalender" };

export default async function KalenderPage({ searchParams }: PageProps<"/kalender">) {
  const ctx = await requireModuleAccess("calendar", "read");
  const sp = await searchParams;
  const tz = ctx.family.timezone;
  const today = formatPlainDate(todayIn(tz));
  const view = parseView(sp.ansicht);
  const raw = typeof sp.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.datum) ? sp.datum : today;
  const date = parsePlainDate(raw);
  const { from, to } = viewRange(view, date);
  const state = ctx.family.state_code as StateCode;

  const [records, categories, schoolHolidays] = await Promise.all([
    loadEventRecords(ctx, from, to),
    loadCategories(ctx),
    fetchSchoolHolidays(state, formatPlainDate(from), formatPlainDate(to)),
  ]);

  return (
    <CalendarPage
      view={view}
      date={raw}
      today={today}
      nowMinutes={utcToZoned(new Date(), tz).minutes}
      occurrences={expandEvents(records, from, to, tz)}
      records={records}
      categories={categories}
      holidays={holidaysInRange(from, to, state)}
      schoolHolidays={schoolHolidays}
      stateName={STATES[state]}
    />
  );
}
