import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadHomeForecast, loadOuting, loadPlaces, loadTemplates } from "@/features/outings/data";
import { OutingDetail } from "@/features/outings/outing-detail";
import { requireModuleAccess } from "@/lib/family/context";

export const metadata: Metadata = { title: "Ausflug" };

export default async function AusflugPage({ params }: PageProps<"/ausfluege/[id]">) {
  const ctx = await requireModuleAccess("trips", "read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [data, places, templates, forecast] = await Promise.all([loadOuting(ctx, id), loadPlaces(ctx), loadTemplates(ctx), loadHomeForecast(ctx)]);
  if (!data) notFound();
  const place = data.outing.placeId ? (places.find((p) => p.id === data.outing.placeId) ?? null) : null;
  const weather = data.outing.date ? (forecast?.days.find((d) => d.date === data.outing.date) ?? null) : null;
  return <OutingDetail outing={data.outing} items={data.items} place={place} places={places} templates={templates} weather={weather} />;
}
