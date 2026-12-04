import type { Metadata } from "next";
import type { OverrideMap, RoleMatrix } from "@/features/settings/permissions-editor";
import { SettingsPage } from "@/features/settings/settings-page";
import { getFamilyContext } from "@/lib/family/context";
import { ALL_MODULES, defaultAccess, hasAccess } from "@/lib/modules";
import { isGoogleCalendarUrl } from "@/features/connections/schemas";
import { prefsFromRow } from "@/features/notifications/prefs";
import { isPushConfigured } from "@/features/notifications/push";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function EinstellungenPage() {
  const ctx = await getFamilyContext();
  const supabase = await createClient();

  const { data: memberships } = await supabase
    .from("family_members")
    .select("family_id, families(name)")
    .eq("user_id", ctx.userId)
    .eq("is_active", true);

  const families = (memberships ?? []).map((m) => ({ id: m.family_id, name: m.families?.name ?? "Familie" }));

  let permissions: { matrix: RoleMatrix; overrides: OverrideMap } | null = null;
  if (ctx.member.role === "admin") {
    const [{ data: roleRows }, { data: overrideRows }] = await Promise.all([
      supabase.from("family_role_permissions").select("role, module, access").eq("family_id", ctx.family.id),
      supabase.from("member_permission_overrides").select("member_id, module, access").eq("family_id", ctx.family.id),
    ]);
    const matrix = {} as RoleMatrix;
    for (const role of ["parent", "child", "caregiver"] as const) {
      matrix[role] = Object.fromEntries(ALL_MODULES.map((m) => [m, defaultAccess(role, m)])) as RoleMatrix[typeof role];
    }
    for (const row of roleRows ?? []) {
      if (row.role !== "admin") matrix[row.role][row.module] = row.access;
    }
    const overrides: OverrideMap = {};
    for (const row of overrideRows ?? []) {
      (overrides[row.member_id] ??= {})[row.module] = row.access;
    }
    permissions = { matrix, overrides };
  }

  const canEditCalendar = hasAccess(ctx.permissions.calendar, "write");
  const isAdmin = hasAccess(ctx.permissions.settings, "write");
  const [prefs, devices, subs, categories, links] = await Promise.all([
    supabase.from("notification_prefs").select("*").eq("member_id", ctx.member.id).maybeSingle(),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("member_id", ctx.member.id),
    canEditCalendar
      ? supabase
          .from("calendar_subscriptions")
          .select("id, name, url, enabled, category_id, last_synced_at, last_error, last_count")
          .eq("family_id", ctx.family.id)
          .order("created_at")
      : Promise.resolve({ data: [] }),
    canEditCalendar ? supabase.from("calendar_categories").select("id, name").eq("family_id", ctx.family.id).order("sort") : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase
          .from("share_links")
          .select("id, kind, name, token_hint, created_at, last_used_at")
          .eq("family_id", ctx.family.id)
          .is("revoked_at", null)
          .order("created_at")
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <SettingsPage
      profileName={ctx.profile.display_name}
      families={families}
      permissions={permissions}
      aiDailyLimit={ctx.family.ai_daily_limit}
      notifications={{
        configured: isPushConfigured(),
        vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
        prefs: prefsFromRow(prefs.data),
        deviceCount: devices.count ?? 0,
        access: {
          calendar: hasAccess(ctx.permissions.calendar, "read"),
          documents: ctx.member.role !== "caregiver" && hasAccess(ctx.permissions.documents, "read"),
          shopping: hasAccess(ctx.permissions.shopping, "read"),
        },
      }}
      connections={{
        canEditCalendar,
        categories: categories.data ?? [],
        // Die geheime Adresse selbst wird nicht an den Browser gegeben
        subscriptions: (subs.data ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          isGoogle: isGoogleCalendarUrl(s.url),
          enabled: s.enabled,
          categoryId: s.category_id,
          lastSyncedAt: s.last_synced_at,
          lastError: s.last_error,
          lastCount: s.last_count,
        })),
        shareLinks: (links.data ?? []).map((l) => ({
          id: l.id,
          kind: l.kind as "calendar_feed" | "display",
          name: l.name,
          hint: l.token_hint,
          createdAt: l.created_at,
          lastUsedAt: l.last_used_at,
        })),
      }}
    />
  );
}
