"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, parsePlainDate, todayIn } from "@/lib/dates";
import { addDays } from "@/lib/recurrence";
import { zonedToUtc } from "@/lib/timezone";
import { formatEuro } from "@/lib/money";
import { completeSchema, outingSchema, placeSchema, templateSchema, type CompleteInput, type OutingInput, type PlaceInput, type TemplateInput } from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };

function revalidateOutings(id?: string) {
  revalidatePath("/ausfluege");
  if (id) revalidatePath(`/ausfluege/${id}`);
  revalidatePath("/");
}

async function requireTripsWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.trips, "write") ? ctx : null;
}

const invalid = (issues: { path: PropertyKey[]; message: string }[]) => ({ fieldErrors: zodFieldErrors(issues), error: issues[0]?.message ?? "Bitte Eingaben prüfen." });

// ---------------------------------------------------------------------------
// Orte
// ---------------------------------------------------------------------------

export async function savePlace(input: PlaceInput): Promise<ActionState & { placeId?: string }> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const parsed = placeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const row = {
    name: v.name,
    category: v.category,
    setting: v.setting,
    address: v.address,
    website: v.website,
    distance_km: v.distanceKm,
    drive_minutes: v.driveMinutes,
    min_age: v.minAge,
    cost_note: v.costNote,
    opening_note: v.openingNote,
    notes: v.notes,
    favorite: v.favorite,
  };
  const supabase = await createClient();
  const res = v.id
    ? await supabase.from("places").update(row).eq("id", v.id).eq("family_id", ctx.family.id).select("id").single()
    : await supabase.from("places").insert({ ...row, family_id: ctx.family.id, created_by: ctx.userId }).select("id").single();
  if (res.error) return { error: res.error.code === "23505" ? "Diesen Ort gibt es schon." : friendlyError(res.error.message) };
  revalidateOutings();
  return { ok: true, placeId: res.data.id, message: v.id ? "Ort gespeichert" : `${v.name} gespeichert` };
}

export async function togglePlaceFavorite(id: string, favorite: boolean): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("places").update({ favorite }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings();
  return { ok: true };
}

export async function deletePlace(id: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("places").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings();
  return { ok: true, message: "Ort gelöscht – Ausflüge bleiben erhalten" };
}

// ---------------------------------------------------------------------------
// Ausflüge
// ---------------------------------------------------------------------------

/** Legt den Kalendertermin zum Ausflug an bzw. aktualisiert ihn (Prozess C). */
async function syncCalendar(
  ctx: FamilyContext,
  outing: { title: string; date: string; startTime: string | null; endTime: string | null; notes: string | null; address: string | null },
  eventId: string | null,
): Promise<{ id: string | null; error?: string }> {
  const supabase = await createClient();
  const tz = ctx.family.timezone;
  const day = parsePlainDate(outing.date);
  const timed = Boolean(outing.startTime);
  const startsAt = timed ? zonedToUtc(day, outing.startTime!, tz) : zonedToUtc(day, "00:00", tz);
  const endsAt = timed
    ? outing.endTime
      ? zonedToUtc(day, outing.endTime, tz)
      : new Date(startsAt.getTime() + 3 * 3600_000)
    : zonedToUtc(addDays(day, 1), "00:00", tz);
  const row = {
    title: `Ausflug: ${outing.title}`.slice(0, 140),
    description: outing.notes,
    location: outing.address,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    all_day: !timed,
  };
  if (eventId) {
    const { error } = await supabase.from("calendar_events").update(row).eq("id", eventId).eq("family_id", ctx.family.id);
    return error ? { id: eventId, error: friendlyError(error.message) } : { id: eventId };
  }
  const { data: category } = await supabase.from("calendar_categories").select("id").eq("family_id", ctx.family.id).eq("key", "leisure").maybeSingle();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({ ...row, family_id: ctx.family.id, category_id: category?.id ?? null, created_by: ctx.userId })
    .select("id")
    .single();
  return error ? { id: null, error: friendlyError(error.message) } : { id: data.id };
}

export async function saveOuting(input: OutingInput): Promise<ActionState & { outingId?: string }> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const parsed = outingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  if (v.participantIds.some((id) => !ctx.members.some((m) => m.id === id))) return { error: "Unbekanntes Familienmitglied." };
  const supabase = await createClient();

  let place: { name: string; address: string | null } | null = null;
  if (v.placeId) {
    const { data } = await supabase.from("places").select("name, address").eq("id", v.placeId).eq("family_id", ctx.family.id).maybeSingle();
    if (!data) return { error: "Ort nicht gefunden." };
    place = data;
  }
  const title = v.title || place!.name;

  let existing: { calendar_event_id: string | null } | null = null;
  if (v.id) {
    const { data } = await supabase.from("outings").select("calendar_event_id").eq("id", v.id).eq("family_id", ctx.family.id).maybeSingle();
    if (!data) return { error: "Ausflug nicht gefunden." };
    existing = data;
  }

  // Kalender nur mit Schreibrecht im Kalender – sonst Hinweis statt stiller Fehler
  const canCalendar = hasAccess(ctx.permissions.calendar, "write");
  let calendarEventId = existing?.calendar_event_id ?? null;
  let calendarNote = "";
  if (v.addToCalendar && v.date) {
    if (!canCalendar) calendarNote = " (Kalendereintrag: keine Berechtigung)";
    else {
      const res = await syncCalendar(ctx, { title, date: v.date, startTime: v.startTime, endTime: v.endTime, notes: v.notes, address: place?.address ?? null }, calendarEventId);
      if (res.error) return { error: res.error };
      calendarEventId = res.id;
    }
  } else if (calendarEventId && canCalendar) {
    await supabase.from("calendar_events").delete().eq("id", calendarEventId).eq("family_id", ctx.family.id);
    calendarEventId = null;
  }

  const row = {
    place_id: v.placeId,
    title,
    date: v.date,
    start_time: v.startTime,
    end_time: v.endTime,
    status: v.status,
    participant_ids: v.participantIds,
    notes: v.notes,
    calendar_event_id: calendarEventId,
  };
  const res = v.id
    ? await supabase.from("outings").update(row).eq("id", v.id).eq("family_id", ctx.family.id).select("id").single()
    : await supabase.from("outings").insert({ ...row, family_id: ctx.family.id, created_by: ctx.userId }).select("id").single();
  if (res.error) return { error: friendlyError(res.error.message) };

  // Neue Ausflüge: Vorlagen mit „automatisch übernehmen“ anwenden
  let packed = 0;
  if (!v.id) {
    const { data: templates } = await supabase.from("packing_templates").select("id").eq("family_id", ctx.family.id).eq("auto_apply", true);
    for (const t of templates ?? []) {
      const { data } = await supabase.rpc("apply_packing_template", { p_outing_id: res.data.id, p_template_id: t.id });
      packed += data ?? 0;
    }
  }
  revalidateOutings(res.data.id);
  if (calendarEventId) revalidatePath("/kalender");
  const what = v.status === "idea" ? "Idee gemerkt" : v.id ? "Ausflug gespeichert" : "Ausflug geplant";
  return {
    ok: true,
    outingId: res.data.id,
    message: `${what}${calendarEventId && v.addToCalendar ? " · im Kalender eingetragen" : ""}${packed ? ` · Packliste mit ${packed} Sachen` : ""}${calendarNote}`,
  };
}

export async function deleteOuting(id: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data } = await supabase.from("outings").select("calendar_event_id").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!data) return { error: "Ausflug nicht gefunden." };
  const { error } = await supabase.from("outings").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  // Den von der App angelegten Kalendertermin mit entfernen
  if (data.calendar_event_id && hasAccess(ctx.permissions.calendar, "write")) {
    await supabase.from("calendar_events").delete().eq("id", data.calendar_event_id).eq("family_id", ctx.family.id);
    revalidatePath("/kalender");
  }
  revalidateOutings();
  return { ok: true, message: "Ausflug gelöscht" };
}

/** Ausflug als erlebt markieren, optional bewerten und Kosten ins Haushaltsbuch übernehmen (Prozess D). */
export async function completeOuting(input: CompleteInput): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const parsed = completeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const supabase = await createClient();
  const { data: outing } = await supabase.from("outings").select("title, date, transaction_id").eq("id", v.id).eq("family_id", ctx.family.id).maybeSingle();
  if (!outing) return { error: "Ausflug nicht gefunden." };

  let transactionId = outing.transaction_id;
  let costNote = "";
  if (v.cost !== null && !transactionId) {
    if (!hasAccess(ctx.permissions.finance, "write")) return { error: "Kosten erfassen: Dir fehlt die Berechtigung für Finanzen." };
    const { data: category } = await supabase.from("finance_categories").select("id").eq("family_id", ctx.family.id).eq("key", "leisure").maybeSingle();
    const { data: tx, error } = await supabase
      .from("transactions")
      .insert({
        family_id: ctx.family.id,
        date: outing.date ?? formatPlainDate(todayIn(ctx.family.timezone)),
        kind: "expense",
        amount: v.cost,
        category_id: category?.id ?? null,
        description: `Ausflug: ${outing.title}`.slice(0, 200),
        source: "manual",
        member_id: ctx.member.id,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) return { error: friendlyError(error.message) };
    transactionId = tx.id;
    costNote = ` · ${formatEuro(v.cost)} unter Freizeit gebucht`;
    revalidatePath("/finanzen");
  }

  const { error } = await supabase
    .from("outings")
    .update({ status: "done", rating: v.rating, memory: v.memory, transaction_id: transactionId, date: outing.date ?? formatPlainDate(todayIn(ctx.family.timezone)) })
    .eq("id", v.id)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings(v.id);
  return { ok: true, message: `Schön war’s!${costNote}` };
}

export async function setOutingStatus(id: string, status: "planned" | "cancelled" | "idea"): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("outings").update({ status }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: error.code === "23514" ? "Für einen geplanten Ausflug bitte zuerst ein Datum eintragen." : friendlyError(error.message) };
  revalidateOutings(id);
  return { ok: true, message: status === "cancelled" ? "Ausflug abgesagt" : "Ausflug wieder geplant" };
}

// ---------------------------------------------------------------------------
// Packliste
// ---------------------------------------------------------------------------

async function outingBelongs(ctx: FamilyContext, outingId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("outings").select("id").eq("id", outingId).eq("family_id", ctx.family.id).maybeSingle();
  return Boolean(data);
}

export async function addPackingItems(outingId: string, text: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const names = [...new Set(text.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean))];
  if (names.length === 0) return { error: "Bitte etwas eingeben." };
  if (names.some((n) => n.length > 80) || names.length > 50) return { error: "Einträge sind zu lang oder zu viele." };
  if (!(await outingBelongs(ctx, outingId))) return { error: "Ausflug nicht gefunden." };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("packing_items").select("name, sort").eq("outing_id", outingId);
  const have = new Set((existing ?? []).map((e) => e.name.trim().toLowerCase()));
  const maxSort = Math.max(0, ...(existing ?? []).map((e) => e.sort));
  const fresh = names.filter((n) => !have.has(n.toLowerCase()));
  if (fresh.length === 0) return { ok: true, message: "Steht schon auf der Packliste" };
  const { error } = await supabase.from("packing_items").insert(fresh.map((name, i) => ({ family_id: ctx.family.id, outing_id: outingId, name, sort: maxSort + i + 1 })));
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings(outingId);
  return { ok: true, message: fresh.length === 1 ? `${fresh[0]} hinzugefügt` : `${fresh.length} Sachen hinzugefügt` };
}

export async function togglePacked(id: string, packed: boolean): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("packing_items").update({ packed }).eq("id", id).eq("family_id", ctx.family.id).select("outing_id").maybeSingle();
  if (error) return { error: friendlyError(error.message) };
  if (data) revalidateOutings(data.outing_id);
  return { ok: true };
}

export async function deletePackingItem(id: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("packing_items").delete().eq("id", id).eq("family_id", ctx.family.id).select("outing_id").maybeSingle();
  if (error) return { error: friendlyError(error.message) };
  if (data) revalidateOutings(data.outing_id);
  return { ok: true };
}

export async function applyTemplate(outingId: string, templateId: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_packing_template", { p_outing_id: outingId, p_template_id: templateId });
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings(outingId);
  const n = data ?? 0;
  return { ok: true, message: n === 0 ? "Alles davon steht schon auf der Liste" : `${n} ${n === 1 ? "Sache" : "Sachen"} übernommen` };
}

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------

export async function saveTemplate(input: TemplateInput): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const items = [...new Map(v.items.map((i) => [i.toLowerCase(), i])).values()];
  const supabase = await createClient();
  const res = v.id
    ? await supabase.from("packing_templates").update({ name: v.name, auto_apply: v.autoApply }).eq("id", v.id).eq("family_id", ctx.family.id).select("id").single()
    : await supabase.from("packing_templates").insert({ family_id: ctx.family.id, name: v.name, auto_apply: v.autoApply, sort: 100 }).select("id").single();
  if (res.error) return { error: res.error.code === "23505" ? "Eine Vorlage mit diesem Namen gibt es schon." : friendlyError(res.error.message) };
  const templateId = res.data.id;
  const del = await supabase.from("packing_template_items").delete().eq("template_id", templateId).eq("family_id", ctx.family.id);
  if (del.error) return { error: friendlyError(del.error.message) };
  if (items.length) {
    const { error } = await supabase.from("packing_template_items").insert(items.map((name, i) => ({ family_id: ctx.family.id, template_id: templateId, name, sort: i + 1 })));
    if (error) return { error: friendlyError(error.message) };
  }
  revalidateOutings();
  return { ok: true, message: v.id ? "Vorlage gespeichert" : `Vorlage „${v.name}“ angelegt` };
}

export async function deleteTemplate(id: string): Promise<ActionState> {
  const ctx = await requireTripsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("packing_templates").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateOutings();
  return { ok: true, message: "Vorlage gelöscht" };
}
