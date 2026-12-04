import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/recurrence";
import { formatPlainDate } from "@/lib/dates";
import { utcToZoned } from "@/lib/timezone";
import { ALL_MODULES, hasAccess, type AccessLevel, type AppModule } from "@/lib/modules";
import { loadEventRecordsWith } from "@/features/calendar/data";
import { expandEvents } from "@/features/calendar/occurrences";
import { planNotifications, type PlanMember } from "./plan";
import { prefsFromRow } from "./prefs";
import { sendPush } from "./push";

export interface RunResult {
  families: number;
  sent: number;
  failed: number;
  removed: number;
}

/**
 * Ein Durchlauf des Mitteilungsdienstes (alle 15 Minuten per Cron).
 * Läuft mit dem Dienstschlüssel, liest aber pro Familie nur, was die
 * jeweilige Person laut ihren Berechtigungen sehen darf.
 */
export async function runNotifications(now = new Date()): Promise<RunResult> {
  const db = createAdminClient();
  const result: RunResult = { families: 0, sent: 0, failed: 0, removed: 0 };

  const { data: subs, error } = await db.from("push_subscriptions").select("id, family_id, member_id, endpoint, p256dh, auth");
  if (error) throw error;
  const byFamily = new Map<string, typeof subs>();
  for (const s of subs ?? []) byFamily.set(s.family_id, [...(byFamily.get(s.family_id) ?? []), s]);

  for (const [familyId, familySubs] of byFamily) {
    try {
      const res = await runFamily(db, familyId, familySubs, now);
      result.families += 1;
      result.sent += res.sent;
      result.failed += res.failed;
      result.removed += res.removed;
    } catch (e) {
      console.error("[notifications] Familie", familyId, e instanceof Error ? e.message : e);
    }
  }

  // Protokoll klein halten
  await db.from("notification_log").delete().lt("sent_at", new Date(now.getTime() - 14 * 86_400_000).toISOString());
  return result;
}

type Db = ReturnType<typeof createAdminClient>;
type Sub = { id: string; member_id: string; endpoint: string; p256dh: string; auth: string };

async function runFamily(db: Db, familyId: string, subs: Sub[], now: Date) {
  const { data: family } = await db.from("families").select("id, timezone").eq("id", familyId).single();
  if (!family) return { sent: 0, failed: 0, removed: 0 };
  const tz = family.timezone;
  const today = utcToZoned(now, tz).date;
  const todayStr = formatPlainDate(today);
  const memberIds = [...new Set(subs.map((s) => s.member_id))];

  const [members, rolePerms, overrides, prefs, log] = await Promise.all([
    db.from("family_members").select("id, display_name, role, birthday, is_active").eq("family_id", familyId),
    db.from("family_role_permissions").select("role, module, access").eq("family_id", familyId),
    db.from("member_permission_overrides").select("member_id, module, access").eq("family_id", familyId),
    db.from("notification_prefs").select("*").in("member_id", memberIds),
    db.from("notification_log").select("member_id, key").in("member_id", memberIds).gte("sent_at", new Date(now.getTime() - 3 * 86_400_000).toISOString()),
  ]);

  const active = (members.data ?? []).filter((m) => m.is_active);
  const access = (memberId: string, module: AppModule): AccessLevel => {
    const m = active.find((x) => x.id === memberId);
    if (!m) return "none";
    if (m.role === "admin") return "write";
    const o = overrides.data?.find((x) => x.member_id === memberId && x.module === module);
    if (o) return o.access;
    return rolePerms.data?.find((x) => x.role === m.role && x.module === module)?.access ?? "none";
  };
  const can = (id: string, module: AppModule) => ALL_MODULES.includes(module) && hasAccess(access(id, module), "read");

  const recipients: PlanMember[] = active
    .filter((m) => memberIds.includes(m.id))
    .map((m) => ({
      id: m.id,
      name: m.display_name,
      access: {
        calendar: can(m.id, "calendar"),
        // Betreuungspersonen sehen nur freigegebene Dokumente – keine Fristen-Mitteilungen
        documents: m.role !== "caregiver" && can(m.id, "documents"),
        shopping: can(m.id, "shopping"),
        household: can(m.id, "household"),
        meals: can(m.id, "meals"),
      },
      prefs: prefsFromRow(prefs.data?.find((p) => p.member_id === m.id) ?? null),
    }));
  if (recipients.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const need = (fn: (p: PlanMember) => boolean) => recipients.some(fn);
  const from = today;
  const to = addDays(today, 2);
  const [records, categories, tasks, meals, documents, shopping] = await Promise.all([
    need((r) => r.access.calendar) ? loadEventRecordsWith(db, familyId, tz, from, to) : Promise.resolve([]),
    db.from("calendar_categories").select("id").eq("family_id", familyId).eq("key", "waste"),
    need((r) => r.prefs.morning && r.access.household)
      ? db.from("tasks").select("title, due_date, task_assignments(member_id)").eq("family_id", familyId).eq("status", "open").lte("due_date", todayStr)
      : Promise.resolve({ data: [] }),
    need((r) => r.prefs.morning && r.access.meals)
      ? db.from("meal_plan_entries").select("date, slot, title, recipes(title)").eq("family_id", familyId).eq("date", todayStr)
      : Promise.resolve({ data: [] }),
    need((r) => r.prefs.deadlines && r.access.documents)
      ? db
          .from("documents")
          .select("id, title, kind, due_date, paid, due_note")
          .eq("family_id", familyId)
          .gte("due_date", todayStr)
          .lte("due_date", formatPlainDate(addDays(today, 7)))
      : Promise.resolve({ data: [] }),
    need((r) => r.prefs.shopping && r.access.shopping)
      ? db
          .from("shopping_items")
          .select("id, name, added_by")
          .eq("family_id", familyId)
          .eq("checked", false)
          .gte("created_at", new Date(now.getTime() - 2 * 3_600_000).toISOString())
          .limit(50)
      : Promise.resolve({ data: [] }),
  ]);

  const planned = planNotifications({
    now,
    timezone: tz,
    recipients,
    family: active.map((m) => ({ id: m.id, name: m.display_name, birthday: m.birthday })),
    occurrences: expandEvents(records, from, to, tz),
    wasteCategoryIds: (categories.data ?? []).map((c) => c.id),
    tasks: (tasks.data ?? []).map((t) => ({
      title: t.title,
      dueDate: t.due_date!,
      memberIds: (t.task_assignments as { member_id: string }[] | null)?.map((a) => a.member_id) ?? [],
    })),
    meals: (meals.data ?? []).map((x) => ({ date: x.date, slot: x.slot, title: x.title ?? (x.recipes as { title: string } | null)?.title ?? "Essen" })),
    documents: (documents.data ?? []).map((d) => ({ id: d.id, title: d.title, kind: d.kind, dueDate: d.due_date, paid: d.paid, dueNote: d.due_note })),
    shopping: (shopping.data ?? []).map((s) => ({ id: s.id, name: s.name, addedBy: s.added_by })),
    sent: new Set((log.data ?? []).map((l) => `${l.member_id}|${l.key}`)),
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;
  for (const n of planned) {
    // Erst protokollieren (verhindert Doppelversand bei parallelen Läufen)
    const { error } = await db.from("notification_log").insert(n.keys.map((key) => ({ member_id: n.memberId, key })));
    if (error) continue; // bereits von einem anderen Lauf versendet
    for (const s of subs.filter((x) => x.member_id === n.memberId)) {
      const status = await sendPush(s, { title: n.title, body: n.body, url: n.url, tag: n.tag });
      if (status === "ok") {
        sent += 1;
        await db.from("push_subscriptions").update({ last_success_at: now.toISOString() }).eq("id", s.id);
      } else if (status === "gone") {
        removed += 1;
        await db.from("push_subscriptions").delete().eq("id", s.id);
      } else failed += 1;
    }
  }
  return { sent, failed, removed };
}
