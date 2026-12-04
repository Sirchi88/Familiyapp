"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { SafeFetchError, safeFetchText } from "@/lib/safe-fetch";
import { parseIcal } from "@/lib/ical";
import { getSiteUrl } from "@/lib/site-url";
import { icalToRows } from "@/features/calendar/ical-rows";
import { hashShareToken, newShareToken } from "./tokens";
import { isSyncDue, shareLinkSchema, subscriptionSchema, type ShareKind, type SubscriptionInput } from "./schemas";

const MAX_EVENTS = 3000;

async function calendarWriter(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.calendar, "write") ? ctx : null;
}

function revalidate() {
  revalidatePath("/einstellungen");
  revalidatePath("/kalender");
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Kalender-Abos (z. B. Google Kalender über die geheime iCal-Adresse)
// ---------------------------------------------------------------------------

export async function addSubscription(input: SubscriptionInput): Promise<ActionState> {
  const ctx = await calendarWriter();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { count } = await supabase.from("calendar_subscriptions").select("id", { count: "exact", head: true }).eq("family_id", ctx.family.id);
  if ((count ?? 0) >= 10) return { error: "Höchstens 10 Kalender-Abos pro Familie." };
  const { data, error } = await supabase
    .from("calendar_subscriptions")
    .insert({ family_id: ctx.family.id, name: parsed.data.name, url: parsed.data.url, category_id: parsed.data.categoryId, created_by: ctx.userId })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error.message) };
  const sync = await runSync(ctx, data.id);
  revalidate();
  if (sync.error) return { ok: true, message: `Abo gespeichert – Abgleich fehlgeschlagen: ${sync.error}` };
  return { ok: true, message: `Kalender verbunden: ${sync.count} Termine übernommen` };
}

export async function updateSubscription(id: string, patch: { enabled?: boolean; name?: string; categoryId?: string | null }): Promise<ActionState> {
  const ctx = await calendarWriter();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const values: { enabled?: boolean; name?: string; category_id?: string | null } = {};
  if (typeof patch.enabled === "boolean") values.enabled = patch.enabled;
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name || name.length > 60) return { error: "Bitte einen Namen mit höchstens 60 Zeichen eingeben." };
    values.name = name;
  }
  if (patch.categoryId !== undefined) values.category_id = patch.categoryId || null;
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_subscriptions").update(values).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (values.category_id !== undefined) {
    await supabase.from("calendar_events").update({ category_id: values.category_id }).eq("subscription_id", id).eq("family_id", ctx.family.id);
  }
  // Abgeschaltet: Termine bleiben nicht als Leichen stehen
  if (values.enabled === false) {
    await supabase.from("calendar_events").delete().eq("subscription_id", id).eq("family_id", ctx.family.id);
    await supabase.from("calendar_subscriptions").update({ last_count: 0, last_synced_at: null }).eq("id", id);
  }
  let message = "Gespeichert";
  if (values.enabled === true) {
    const sync = await runSync(ctx, id);
    message = sync.error ? `Eingeschaltet – Abgleich fehlgeschlagen: ${sync.error}` : `Eingeschaltet: ${sync.count} Termine übernommen`;
  } else if (values.enabled === false) message = "Ausgeschaltet – Termine aus diesem Kalender wurden entfernt";
  revalidate();
  return { ok: true, message };
}

export async function deleteSubscription(id: string): Promise<ActionState> {
  const ctx = await calendarWriter();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const supabase = await createClient();
  // Termine werden per ON DELETE CASCADE mit entfernt
  const { error } = await supabase.from("calendar_subscriptions").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidate();
  return { ok: true, message: "Abo entfernt" };
}

export async function syncSubscription(id: string): Promise<ActionState> {
  const ctx = await calendarWriter();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const res = await runSync(ctx, id);
  revalidate();
  return res.error ? { error: res.error } : { ok: true, message: `Aktualisiert: ${res.count} Termine` };
}

/** Wird beim Öffnen des Kalenders aufgerufen; gleicht fällige Abos ab */
export async function syncDueSubscriptions(): Promise<{ synced: number }> {
  const ctx = await calendarWriter();
  if (!ctx) return { synced: 0 };
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_subscriptions").select("id, last_synced_at").eq("family_id", ctx.family.id).eq("enabled", true);
  const due = (data ?? []).filter((s) => isSyncDue(s.last_synced_at));
  for (const s of due) await runSync(ctx, s.id);
  if (due.length) revalidatePath("/kalender");
  return { synced: due.length };
}

async function runSync(ctx: FamilyContext, id: string): Promise<{ count?: number; error?: string }> {
  const supabase = await createClient();
  const { data: sub } = await supabase.from("calendar_subscriptions").select("id, url, category_id, enabled").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!sub) return { error: "Abo nicht gefunden." };
  if (!sub.enabled) return { error: "Das Abo ist ausgeschaltet." };

  const fail = async (message: string) => {
    await supabase.from("calendar_subscriptions").update({ last_error: message.slice(0, 300), last_synced_at: new Date().toISOString() }).eq("id", id);
    return { error: message };
  };

  let text: string;
  try {
    text = (await safeFetchText(sub.url, { accept: "text/calendar, text/plain;q=0.8", maxBytes: 8_000_000, timeoutMs: 15_000 })).text;
  } catch (e) {
    return fail(e instanceof SafeFetchError ? e.message : "Kalender konnte nicht geladen werden.");
  }
  if (!/BEGIN:VCALENDAR/i.test(text)) return fail("Unter der Adresse liegt kein Kalender (iCal).");

  const { rows } = icalToRows(parseIcal(text), {
    familyId: ctx.family.id,
    timezone: ctx.family.timezone,
    categoryId: sub.category_id,
    userId: ctx.userId,
    subscriptionId: id,
    notBefore: new Date(Date.now() - 60 * 24 * 60 * 60_000),
  });
  if (rows.length > MAX_EVENTS) return fail(`Zu viele Termine (${rows.length}, höchstens ${MAX_EVENTS}).`);

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from("calendar_events").upsert(rows.slice(i, i + 500), { onConflict: "family_id,source,external_uid" });
    if (error) return fail(friendlyError(error.message) ?? "Speichern fehlgeschlagen.");
  }

  // Termine, die im Quellkalender nicht mehr vorkommen, entfernen
  const keep = new Set(rows.map((r) => r.external_uid));
  const { data: existing } = await supabase.from("calendar_events").select("id, external_uid").eq("subscription_id", id).eq("family_id", ctx.family.id);
  const stale = (existing ?? []).filter((e) => !e.external_uid || !keep.has(e.external_uid)).map((e) => e.id);
  for (let i = 0; i < stale.length; i += 200) {
    await supabase.from("calendar_events").delete().in("id", stale.slice(i, i + 200));
  }

  await supabase
    .from("calendar_subscriptions")
    .update({ last_synced_at: new Date().toISOString(), last_error: null, last_count: rows.length })
    .eq("id", id);
  return { count: rows.length };
}

// ---------------------------------------------------------------------------
// Geheime Links: Kalender-Feed und Wanddisplay (nur Administratoren)
// ---------------------------------------------------------------------------

export async function createShareLink(input: { kind: ShareKind; name: string }): Promise<ActionState & { url?: string }> {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions.settings, "write")) return { error: "Nur Administratoren können Links erstellen." };
  const parsed = shareLinkSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { count } = await supabase
    .from("share_links")
    .select("id", { count: "exact", head: true })
    .eq("family_id", ctx.family.id)
    .is("revoked_at", null);
  if ((count ?? 0) >= 20) return { error: "Zu viele aktive Links. Bitte erst alte widerrufen." };

  const token = newShareToken();
  const { error } = await supabase.from("share_links").insert({
    family_id: ctx.family.id,
    kind: parsed.data.kind,
    name: parsed.data.name,
    token_hash: hashShareToken(token),
    token_hint: token.slice(0, 6),
    created_by: ctx.userId,
  });
  if (error) return { error: friendlyError(error.message) };
  const base = await getSiteUrl();
  const url = parsed.data.kind === "calendar_feed" ? `${base}/api/feed/${token}.ics` : `${base}/wand/${token}`;
  revalidatePath("/einstellungen");
  return { ok: true, url, message: "Link erstellt" };
}

export async function revokeShareLink(id: string): Promise<ActionState> {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions.settings, "write")) return { error: "Nur Administratoren können Links widerrufen." };
  const supabase = await createClient();
  const { error } = await supabase.from("share_links").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/einstellungen");
  return { ok: true, message: "Link widerrufen – er funktioniert ab sofort nicht mehr" };
}
