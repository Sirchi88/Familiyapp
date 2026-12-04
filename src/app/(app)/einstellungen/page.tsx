import type { Metadata } from "next";
import type { OverrideMap, RoleMatrix } from "@/features/settings/permissions-editor";
import { SettingsPage } from "@/features/settings/settings-page";
import { getFamilyContext } from "@/lib/family/context";
import { ALL_MODULES, defaultAccess } from "@/lib/modules";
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

  return <SettingsPage profileName={ctx.profile.display_name} families={families} permissions={permissions} aiDailyLimit={ctx.family.ai_daily_limit} />;
}
