"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { addDays } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";
import { zonedToUtc } from "@/lib/timezone";
import { parseIcal } from "@/lib/ical";
import { parseRule } from "@/lib/recurrence";
import { loadEventRecord, loadOccurrences } from "./data";
import { findConflicts, seriesUntil, type Occurrence } from "./occurrences";
import { commentSchema, eventInputSchema, followUpSchema, icalImportSchema, type EventInput } from "./schemas";

export interface SaveEventResult extends ActionState {
  conflicts?: Pick<Occurrence, "title" | "startDate" | "startTime" | "endTime" | "memberIds">[];
  eventId?: string;
}

function revalidateCalendar() {
  revalidatePath("/kalender");
  revalidatePath("/");
}

async function requireCalendarWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.calendar, "write") ? ctx : null;
}

const memberIdsValid = (ctx: FamilyContext, ids: (string | null)[]) =>
  ids.every((id) => id === null || ctx.members.some((m) => m.id === id));

// ---------------------------------------------------------------------------
// Termin speichern (neu, ganze Serie oder einzelnes Vorkommen)
// ---------------------------------------------------------------------------

export async function saveEvent(input: EventInput): Promise<SaveEventResult> {
  const ctx = await requireCalendarWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };

  const parsed = eventInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;

  if (!memberIdsValid(ctx, [...v.memberIds, v.dropoffMemberId, v.pickupMemberId])) {
    return { error: "Unbekanntes Familienmitglied." };
  }

  const tz = ctx.family.timezone;
  const startDay = parsePlainDate(v.startDate);
  const endDay = parsePlainDate(v.endDate);
  const startsAt = v.allDay ? zonedToUtc(startDay, "00:00", tz) : zonedToUtc(startDay, v.startTime, tz);
  const endsAt = v.allDay ? zonedToUtc(addDays(endDay, 1), "00:00", tz) : zonedToUtc(endDay, v.endTime, tz);

  const supabase = await createClient();
  const existing = v.id ? await loadEventRecord(ctx, v.id) : null;
  if (v.id && !existing) return { error: "Termin nicht gefunden." };

  // Einzelnes Vorkommen einer Serie bearbeiten → eigener Ausnahmetermin
  const editSingleOfSeries = existing?.recurrence_rule && v.scope === "single";
  if (editSingleOfSeries && !v.occurrenceDate) return { error: "Vorkommen fehlt." };

  // Konfliktprüfung
  if (!v.ignoreConflicts && !v.allDay && v.memberIds.length > 0) {
    const occ = await loadOccurrences(ctx, addDays(startDay, -1), addDays(endDay, 1));
    const exclude = existing ? [existing.id, ...(existing.recurrence_parent_id ? [existing.recurrence_parent_id] : [])] : [];
    // Bei Einzeländerung einer Serie nur das betroffene Vorkommen ausschließen
    const candidates = editSingleOfSeries
      ? occ.filter((o) => !(o.seriesId === existing!.id && o.occurrenceDate === v.occurrenceDate))
      : occ;
    const conflicts = findConflicts(
      {
        start: startsAt.toISOString(),
        end: endsAt.toISOString(),
        allDay: false,
        memberIds: v.memberIds,
        excludeEventIds: editSingleOfSeries ? [] : exclude,
      },
      candidates,
    );
    if (conflicts.length > 0) {
      return {
        conflicts: conflicts.map((c) => ({
          title: c.title,
          startDate: c.startDate,
          startTime: c.startTime,
          endTime: c.endTime,
          memberIds: c.memberIds.filter((m) => v.memberIds.includes(m)),
        })),
      };
    }
  }

  const isOverride = Boolean(editSingleOfSeries) || Boolean(existing?.recurrence_parent_id);
  const rule = isOverride ? null : v.recurrenceRule;

  const values = {
    family_id: ctx.family.id,
    title: v.title,
    description: v.description || null,
    location: v.location || null,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    all_day: v.allDay,
    category_id: v.categoryId,
    recurrence_rule: rule,
    recurrence_until: rule ? seriesUntil(rule, v.startDate) : null,
    reminder_minutes: v.reminderMinutes,
    dropoff_member_id: v.dropoffMemberId,
    pickup_member_id: v.pickupMemberId,
  };

  let eventId: string;
  if (editSingleOfSeries) {
    const { data, error } = await supabase
      .from("calendar_events")
      .insert({ ...values, recurrence_parent_id: existing!.id, recurrence_date: v.occurrenceDate!, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) return { error: friendlyError(error.message) };
    eventId = data.id;
  } else if (existing) {
    const { error } = await supabase.from("calendar_events").update(values).eq("id", existing.id);
    if (error) return { error: friendlyError(error.message) };
    eventId = existing.id;
  } else {
    const { data, error } = await supabase
      .from("calendar_events")
      .insert({ ...values, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) return { error: friendlyError(error.message) };
    eventId = data.id;
  }

  // Teilnehmende ersetzen
  const del = await supabase.from("calendar_event_members").delete().eq("event_id", eventId);
  if (del.error) return { error: friendlyError(del.error.message) };
  if (v.memberIds.length > 0) {
    const ins = await supabase
      .from("calendar_event_members")
      .insert(v.memberIds.map((member_id) => ({ event_id: eventId, member_id, family_id: ctx.family.id })));
    if (ins.error) return { error: friendlyError(ins.error.message) };
  }

  revalidateCalendar();
  return { ok: true, eventId, message: existing ? "Termin gespeichert" : "Termin erstellt" };
}

// ---------------------------------------------------------------------------
// Termin löschen
// ---------------------------------------------------------------------------

export async function deleteEvent(input: { id: string; scope: "single" | "all"; occurrenceDate?: string | null }): Promise<ActionState> {
  const ctx = await requireCalendarWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const event = await loadEventRecord(ctx, input.id);
  if (!event) return { error: "Termin nicht gefunden." };
  const supabase = await createClient();

  // Einzelnes Vorkommen einer Serie → als Ausnahme vermerken
  if (event.recurrence_rule && input.scope === "single") {
    if (!input.occurrenceDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.occurrenceDate)) return { error: "Vorkommen fehlt." };
    const exceptions = [...new Set([...event.recurrence_exceptions, input.occurrenceDate])];
    const { error } = await supabase.from("calendar_events").update({ recurrence_exceptions: exceptions }).eq("id", event.id);
    if (error) return { error: friendlyError(error.message) };
    revalidateCalendar();
    return { ok: true, message: "Termin entfernt" };
  }

  // Geändertes Einzelvorkommen: löschen und in der Serie als Ausnahme vermerken
  if (event.recurrence_parent_id && input.scope === "single") {
    const parent = await loadEventRecord(ctx, event.recurrence_parent_id);
    if (parent && event.recurrence_date) {
      const exceptions = [...new Set([...parent.recurrence_exceptions, event.recurrence_date])];
      const upd = await supabase.from("calendar_events").update({ recurrence_exceptions: exceptions }).eq("id", parent.id);
      if (upd.error) return { error: friendlyError(upd.error.message) };
    }
  }

  const targetId = input.scope === "all" && event.recurrence_parent_id ? event.recurrence_parent_id : event.id;
  const { error } = await supabase.from("calendar_events").delete().eq("id", targetId).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateCalendar();
  return { ok: true, message: input.scope === "all" ? "Serie gelöscht" : "Termin gelöscht" };
}

// ---------------------------------------------------------------------------
// Kommentare
// ---------------------------------------------------------------------------

export async function addComment(input: { eventId: string; body: string }): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_event_comments").insert({
    event_id: parsed.data.eventId,
    family_id: ctx.family.id,
    author_member_id: ctx.member.id,
    body: parsed.data.body,
  });
  if (error) return { error: friendlyError(error.message) };
  return { ok: true };
}

export async function deleteComment(id: string): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("calendar_event_comments")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Dafür fehlt dir die Berechtigung." };
  return { ok: true };
}

export async function loadComments(eventId: string) {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { data } = await supabase
    .from("calendar_event_comments")
    .select("id, body, created_at, author_member_id")
    .eq("event_id", eventId)
    .eq("family_id", ctx.family.id)
    .order("created_at");
  return (data ?? []).map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, authorId: c.author_member_id }));
}

/** Verknüpfte Folgeaufgaben eines Termins */
export async function loadLinkedTasks(eventId: string) {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions.household, "read")) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("tasks")
    .select("id, title, status, due_date")
    .eq("family_id", ctx.family.id)
    .eq("source_event_id", eventId)
    .order("due_date");
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Folgeaufgaben aus Termin anlegen (nach Bestätigung durch den Nutzer)
// ---------------------------------------------------------------------------

export async function createFollowUpTasks(input: {
  eventId: string;
  tasks: { title: string; dueDate: string | null; memberIds: string[] }[];
}): Promise<ActionState> {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions.household, "write")) return { error: "Dafür fehlt dir die Berechtigung (Haushalt)." };
  const parsed = followUpSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!memberIdsValid(ctx, parsed.data.tasks.flatMap((t) => t.memberIds))) return { error: "Unbekanntes Familienmitglied." };

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("tasks")
    .insert(
      parsed.data.tasks.map((t) => ({
        family_id: ctx.family.id,
        title: t.title,
        due_date: t.dueDate,
        source_event_id: parsed.data.eventId,
        created_by: ctx.userId,
      })),
    )
    .select("id");
  if (error) return { error: friendlyError(error.message) };

  const assignments = created.flatMap((row, i) =>
    parsed.data.tasks[i].memberIds.map((member_id) => ({ task_id: row.id, member_id, family_id: ctx.family.id })),
  );
  if (assignments.length) {
    const res = await supabase.from("task_assignments").insert(assignments);
    if (res.error) return { error: friendlyError(res.error.message) };
  }

  revalidatePath("/haushalt");
  revalidatePath("/");
  return { ok: true, message: `${created.length} ${created.length === 1 ? "Aufgabe" : "Aufgaben"} erstellt` };
}

// ---------------------------------------------------------------------------
// iCal-Import (z. B. Abfuhrkalender des Landkreises, Kita-, Schul-, Vereinstermine)
// ---------------------------------------------------------------------------

function isAllowedImportUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    // Keine internen Ziele (Schutz vor Server-Side Request Forgery)
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
    return true;
  } catch {
    return false;
  }
}

export async function importIcal(input: { url?: string; content?: string; categoryId?: string | null }): Promise<ActionState & { imported?: number; updated?: number; skipped?: number }> {
  const ctx = await requireCalendarWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const parsed = icalImportSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (parsed.data.categoryId && !(await categoryBelongs(ctx, parsed.data.categoryId))) return { error: "Unbekannte Kategorie." };

  let text = parsed.data.content;
  if (!text && parsed.data.url) {
    if (!isAllowedImportUrl(parsed.data.url)) return { error: "Bitte eine öffentliche https- oder webcal-Adresse angeben." };
    try {
      const res = await fetch(parsed.data.url, { signal: AbortSignal.timeout(10000), headers: { accept: "text/calendar" } });
      if (!res.ok) return { error: `Kalender konnte nicht geladen werden (Status ${res.status}).` };
      text = (await res.text()).slice(0, 2_000_000);
    } catch {
      return { error: "Kalender konnte nicht geladen werden. Bitte Adresse prüfen." };
    }
  }
  if (!text) return { error: "Bitte eine Datei auswählen oder eine Adresse eingeben." };

  const events = parseIcal(text);
  if (events.length === 0) return { error: "In der Datei wurden keine Termine gefunden." };
  if (events.length > 1500) return { error: "Zu viele Termine (max. 1500 pro Import)." };

  const tz = ctx.family.timezone;
  let skipped = 0;
  const rows = events.flatMap((e) => {
    try {
      const start = parsePlainDate(e.start.date);
      const end = e.end ? parsePlainDate(e.end.date) : null;
      let startsAt: Date;
      let endsAt: Date;
      if (e.allDay) {
        startsAt = zonedToUtc(start, "00:00", tz);
        // DTEND ist bei ganztägigen Terminen exklusiv
        endsAt = zonedToUtc(end && formatPlainDate(end) > e.start.date ? end : addDays(start, 1), "00:00", tz);
      } else {
        const toInstant = (v: NonNullable<typeof e.end>) =>
          v.utc ? new Date(`${v.date}T${v.time}:00Z`) : zonedToUtc(parsePlainDate(v.date), v.time!, v.tzid ?? tz);
        startsAt = toInstant(e.start);
        endsAt = e.end?.time ? toInstant(e.end) : new Date(startsAt.getTime() + 60 * 60_000);
      }
      let rule: string | null = null;
      if (e.rrule) {
        try {
          const normalized = e.rrule
            .split(";")
            .filter((p) => /^(FREQ|INTERVAL|BYDAY|COUNT|UNTIL)=/.test(p))
            .map((p) => (p.startsWith("UNTIL=") ? p.slice(0, 14) : p))
            .join(";");
          parseRule(normalized);
          rule = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$/.test(normalized) ? normalized : null;
        } catch {
          rule = null;
        }
      }
      return [
        {
          family_id: ctx.family.id,
          title: e.summary.slice(0, 140),
          description: e.description?.slice(0, 4000) ?? null,
          location: e.location?.slice(0, 200) ?? null,
          starts_at: startsAt.toISOString(),
          ends_at: (endsAt < startsAt ? startsAt : endsAt).toISOString(),
          all_day: e.allDay,
          category_id: parsed.data.categoryId,
          recurrence_rule: rule,
          recurrence_until: rule ? seriesUntil(rule, e.start.date) : null,
          source: "ical",
          external_uid: e.uid.slice(0, 500),
          created_by: ctx.userId,
        },
      ];
    } catch {
      skipped += 1;
      return [];
    }
  });

  // Doppelte UIDs innerhalb einer Datei zusammenführen
  const unique = [...new Map(rows.map((r) => [r.external_uid, r])).values()];
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("calendar_events")
    .select("external_uid")
    .eq("family_id", ctx.family.id)
    .eq("source", "ical")
    .in("external_uid", unique.map((r) => r.external_uid));
  const known = new Set((existing ?? []).map((r) => r.external_uid));

  for (let i = 0; i < unique.length; i += 500) {
    const { error } = await supabase
      .from("calendar_events")
      .upsert(unique.slice(i, i + 500), { onConflict: "family_id,source,external_uid" });
    if (error) return { error: friendlyError(error.message) };
  }

  revalidateCalendar();
  revalidatePath("/haushalt");
  const updated = unique.filter((r) => known.has(r.external_uid)).length;
  const imported = unique.length - updated;
  return {
    ok: true,
    imported,
    updated,
    skipped,
    message: `${imported} neu, ${updated} aktualisiert${skipped ? `, ${skipped} übersprungen` : ""}`,
  };
}

async function categoryBelongs(ctx: FamilyContext, id: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("calendar_categories")
    .select("id", { count: "exact", head: true })
    .eq("id", id)
    .eq("family_id", ctx.family.id);
  return Boolean(count);
}
