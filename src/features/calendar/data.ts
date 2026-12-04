import "server-only";

import { addDays } from "@/lib/recurrence";
import { formatPlainDate, type PlainDate } from "@/lib/dates";
import { zonedToUtc } from "@/lib/timezone";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import { expandEvents, type EventRecord, type Occurrence } from "./occurrences";

const EVENT_COLUMNS =
  "id, title, description, location, starts_at, ends_at, all_day, category_id, color, recurrence_rule, recurrence_exceptions, recurrence_parent_id, recurrence_date, dropoff_member_id, pickup_member_id, reminder_minutes, source, calendar_event_members(member_id)";

type Row = Omit<EventRecord, "member_ids"> & { calendar_event_members: { member_id: string }[] };

const toRecord = (r: Row): EventRecord => {
  const { calendar_event_members, ...rest } = r;
  return { ...rest, member_ids: calendar_event_members.map((m) => m.member_id) };
};

/** Lädt alle Termine, die den Bereich [from, to] (lokale Tage) berühren können. */
export async function loadEventRecords(ctx: FamilyContext, from: PlainDate, to: PlainDate): Promise<EventRecord[]> {
  return loadEventRecordsWith(await createClient(), ctx.family.id, ctx.family.timezone, from, to);
}

/** Wie loadEventRecords, aber mit beliebigem Client (z. B. serverseitiger Mitteilungsdienst) */
export async function loadEventRecordsWith(
  supabase: SupabaseClient<Database>,
  familyId: string,
  tz: string,
  from: PlainDate,
  to: PlainDate,
): Promise<EventRecord[]> {
  // Etwas Puffer für mehrtägige Termine
  const startUtc = zonedToUtc(addDays(from, -1), "00:00", tz).toISOString();
  const endUtc = zonedToUtc(addDays(to, 1), "00:00", tz).toISOString();

  const [single, recurring] = await Promise.all([
    supabase
      .from("calendar_events")
      .select(EVENT_COLUMNS)
      .eq("family_id", familyId)
      .is("recurrence_rule", null)
      .lt("starts_at", endUtc)
      .gt("ends_at", startUtc),
    supabase
      .from("calendar_events")
      .select(EVENT_COLUMNS)
      .eq("family_id", familyId)
      .not("recurrence_rule", "is", null)
      .lt("starts_at", endUtc)
      .or(`recurrence_until.is.null,recurrence_until.gte.${formatPlainDate(addDays(from, -31))}`),
  ]);
  if (single.error) throw single.error;
  if (recurring.error) throw recurring.error;
  return [...(single.data as unknown as Row[]), ...(recurring.data as unknown as Row[])].map(toRecord);
}

export async function loadOccurrences(ctx: FamilyContext, from: PlainDate, to: PlainDate): Promise<Occurrence[]> {
  return expandEvents(await loadEventRecords(ctx, from, to), from, to, ctx.family.timezone);
}

export async function loadEventRecord(ctx: FamilyContext, id: string): Promise<EventRecord | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_events").select(EVENT_COLUMNS).eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  return data ? toRecord(data as unknown as Row) : null;
}

export async function loadCategories(ctx: FamilyContext) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("calendar_categories")
    .select("id, key, name, color, sort")
    .eq("family_id", ctx.family.id)
    .order("sort");
  return data ?? [];
}

export type CalendarCategory = Awaited<ReturnType<typeof loadCategories>>[number];
