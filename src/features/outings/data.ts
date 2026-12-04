import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import { fetchForecast, type WeatherDay } from "@/lib/weather/open-meteo";
import type { PlaceCategory, PlaceSetting } from "./places";
import type { OutingStatus } from "./schemas";

export interface PlaceView {
  id: string;
  name: string;
  category: PlaceCategory;
  setting: PlaceSetting;
  address: string | null;
  website: string | null;
  distanceKm: number | null;
  driveMinutes: number | null;
  minAge: number | null;
  costNote: string | null;
  openingNote: string | null;
  notes: string | null;
  favorite: boolean;
}

export interface OutingView {
  id: string;
  placeId: string | null;
  title: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  status: OutingStatus;
  participantIds: string[];
  notes: string | null;
  calendarEventId: string | null;
  transactionId: string | null;
  rating: number | null;
  memory: string | null;
  packed: number;
  packTotal: number;
}

export interface PackingItemView {
  id: string;
  name: string;
  memberId: string | null;
  packed: boolean;
}

export interface TemplateView {
  id: string;
  name: string;
  autoApply: boolean;
  items: string[];
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export async function loadPlaces(ctx: FamilyContext): Promise<PlaceView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("places")
    .select("id, name, category, setting, address, website, distance_km, drive_minutes, min_age, cost_note, opening_note, notes, favorite")
    .eq("family_id", ctx.family.id)
    .order("name")
    .limit(1000);
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category as PlaceCategory,
    setting: p.setting,
    address: p.address,
    website: p.website,
    distanceKm: p.distance_km === null ? null : Number(p.distance_km),
    driveMinutes: p.drive_minutes,
    minAge: p.min_age,
    costNote: p.cost_note,
    openingNote: p.opening_note,
    notes: p.notes,
    favorite: p.favorite,
  }));
}

export async function loadOutings(ctx: FamilyContext): Promise<OutingView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("outings")
    .select("id, place_id, title, date, start_time, end_time, status, participant_ids, notes, calendar_event_id, transaction_id, rating, memory, packing_items(packed)")
    .eq("family_id", ctx.family.id)
    .order("date", { ascending: true, nullsFirst: false })
    .order("created_at")
    .limit(1000);
  if (error) throw error;
  return data.map((o) => ({
    id: o.id,
    placeId: o.place_id,
    title: o.title,
    date: o.date,
    startTime: hhmm(o.start_time),
    endTime: hhmm(o.end_time),
    status: o.status,
    participantIds: o.participant_ids,
    notes: o.notes,
    calendarEventId: o.calendar_event_id,
    transactionId: o.transaction_id,
    rating: o.rating,
    memory: o.memory,
    packed: o.packing_items.filter((i) => i.packed).length,
    packTotal: o.packing_items.length,
  }));
}

export async function loadOuting(ctx: FamilyContext, id: string) {
  const outings = await loadOutings(ctx);
  const outing = outings.find((o) => o.id === id);
  if (!outing) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("packing_items").select("id, name, member_id, packed").eq("outing_id", id).order("sort").order("created_at");
  if (error) throw error;
  return { outing, items: data.map((i) => ({ id: i.id, name: i.name, memberId: i.member_id, packed: i.packed })) satisfies PackingItemView[] };
}

export async function loadTemplates(ctx: FamilyContext): Promise<TemplateView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("packing_templates")
    .select("id, name, auto_apply, packing_template_items(name, sort)")
    .eq("family_id", ctx.family.id)
    .order("sort")
    .order("name");
  if (error) throw error;
  return data.map((t) => ({
    id: t.id,
    name: t.name,
    autoApply: t.auto_apply,
    items: [...t.packing_template_items].sort((a, b) => a.sort - b.sort).map((i) => i.name),
  }));
}

/**
 * 7-Tage-Vorhersage am Wohnort (Open-Meteo). Ohne hinterlegten Wohnort oder bei
 * Ausfall des Dienstes: null – es werden keine Wetterdaten erfunden.
 */
export async function loadHomeForecast(ctx: FamilyContext): Promise<{ location: string | null; days: WeatherDay[] } | null> {
  const { latitude, longitude, timezone, location_name } = ctx.family;
  if (latitude === null || longitude === null) return null;
  try {
    const forecast = await fetchForecast(latitude, longitude, timezone);
    return { location: location_name, days: forecast.days };
  } catch (error) {
    console.error("[outings/weather]", error);
    return null;
  }
}
