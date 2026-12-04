"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext } from "@/lib/family/context";
import { friendlyError, type ActionState } from "@/lib/actions/types";
import { prefsSchema, prefsToRow } from "./prefs";
import { isPushConfigured, sendPush } from "./push";
import type { NotificationPrefs } from "./plan";

const subscriptionSchema = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});

/** Speichert dieses Gerät für Mitteilungen an die angemeldete Person */
export async function savePushSubscription(input: unknown, userAgent?: string): Promise<ActionState> {
  if (!isPushConfigured()) return { error: "Mitteilungen sind auf dem Server noch nicht eingerichtet." };
  const ctx = await getFamilyContext();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { error: "Das Gerät hat keine gültige Anmeldung geliefert." };
  const supabase = await createClient();
  // Gleiches Gerät (Endpoint) ggf. von einer anderen Familie/Person übernehmen
  await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    family_id: ctx.family.id,
    member_id: ctx.member.id,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: userAgent?.slice(0, 300) ?? null,
  });
  if (error) {
    if (error.code === "23505") return { error: "Dieses Gerät ist bereits mit einem anderen Konto verbunden. Bitte dort zuerst abmelden." };
    return { error: friendlyError(error.message) };
  }
  revalidatePath("/einstellungen");
  return { ok: true, message: "Mitteilungen auf diesem Gerät aktiviert" };
}

export async function removePushSubscription(endpoint: string): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("member_id", ctx.member.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/einstellungen");
  return { ok: true, message: "Mitteilungen auf diesem Gerät ausgeschaltet" };
}

export async function updateNotificationPrefs(prefs: NotificationPrefs): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const parsed = prefsSchema.safeParse(prefs);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_prefs")
    .upsert({ member_id: ctx.member.id, family_id: ctx.family.id, ...prefsToRow(parsed.data) }, { onConflict: "member_id" });
  if (error) return { error: friendlyError(error.message) };
  return { ok: true, message: "Gespeichert" };
}

export async function sendTestNotification(): Promise<ActionState> {
  if (!isPushConfigured()) return { error: "Mitteilungen sind auf dem Server noch nicht eingerichtet." };
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { data: subs } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("member_id", ctx.member.id);
  if (!subs?.length) return { error: "Auf keinem Gerät aktiviert." };
  let ok = 0;
  for (const s of subs) {
    const status = await sendPush(s, { title: "Family Hub", body: "So sehen Mitteilungen aus 👋", url: "/einstellungen#mitteilungen", tag: "test" });
    if (status === "ok") ok += 1;
    if (status === "gone") await supabase.from("push_subscriptions").delete().eq("id", s.id);
  }
  return ok ? { ok: true, message: `Test an ${ok} ${ok === 1 ? "Gerät" : "Geräte"} gesendet` } : { error: "Senden fehlgeschlagen. Bitte das Gerät neu aktivieren." };
}
