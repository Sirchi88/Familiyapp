import type { Metadata } from "next";
import { loadHomeForecast, loadOutings, loadPlaces, loadTemplates } from "@/features/outings/data";
import { OutingsPage, type OutingsTab } from "@/features/outings/outings-page";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Ausflüge" };

const TABS: OutingsTab[] = ["planen", "orte", "erlebt", "packlisten"];

export default async function AusfluegePage({ searchParams }: PageProps<"/ausfluege">) {
  const ctx = await requireModuleAccess("trips", "read");
  const sp = await searchParams;
  const tab = TABS.find((t) => t === sp.tab) ?? "planen";
  const [places, outings, templates, forecast] = await Promise.all([loadPlaces(ctx), loadOutings(ctx), loadTemplates(ctx), loadHomeForecast(ctx)]);
  return (
    <OutingsPage
      tab={tab}
      today={formatPlainDate(todayIn(ctx.family.timezone))}
      places={places}
      outings={outings}
      templates={templates}
      forecast={forecast}
      hasLocation={ctx.family.latitude !== null && ctx.family.longitude !== null}
    />
  );
}
