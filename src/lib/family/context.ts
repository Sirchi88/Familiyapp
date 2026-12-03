import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ALL_MODULES, hasAccess, type AccessLevel, type AppModule, type PermissionMap } from "@/lib/modules";
import type { Tables } from "@/types/database";

export type Family = Tables<"families">;
export type FamilyMember = Tables<"family_members">;
export type Profile = Tables<"profiles">;

export interface FamilyContext {
  userId: string;
  email: string | null;
  profile: Profile;
  family: Family;
  member: FamilyMember;
  members: FamilyMember[];
  permissions: PermissionMap;
}

/** Aktuell angemeldeter Nutzer (verifiziert über Supabase Auth). */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

/**
 * Lädt den vollständigen Familienkontext für den angemeldeten Nutzer.
 * Leitet zur Anmeldung bzw. zum Onboarding um, wenn nötig.
 * Pro Request nur einmal ausgeführt (React cache).
 */
export const getFamilyContext = cache(async (): Promise<FamilyContext> => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");

  // Aktive Familie bestimmen – Fallback auf erste Mitgliedschaft
  let familyId = profile.active_family_id;
  if (!familyId) {
    const { data: first } = await supabase
      .from("family_members")
      .select("family_id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!first) redirect("/onboarding");
    familyId = first.family_id;
    await supabase.from("profiles").update({ active_family_id: familyId }).eq("id", user.id);
  }

  const [familyRes, membersRes, permsRes] = await Promise.all([
    supabase.from("families").select("*").eq("id", familyId).maybeSingle(),
    supabase.from("family_members").select("*").eq("family_id", familyId).order("created_at"),
    supabase.rpc("my_permissions", { p_family_id: familyId }),
  ]);

  const family = familyRes.data;
  const members = membersRes.data ?? [];
  const member = members.find((m) => m.user_id === user.id && m.is_active);
  if (!family || !member) redirect("/onboarding");

  const permissions = Object.fromEntries(ALL_MODULES.map((m) => [m, "none"])) as PermissionMap;
  for (const row of permsRes.data ?? []) permissions[row.module] = row.access;

  return {
    userId: user.id,
    email: user.email ?? null,
    profile,
    family,
    member,
    members,
    permissions,
  };
});

/** Bricht ab (404), wenn der Nutzer für ein Modul nicht berechtigt ist. */
export async function requireModuleAccess(module: AppModule, min: AccessLevel = "read") {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions[module], min)) {
    redirect("/?kein-zugriff=" + module);
  }
  return ctx;
}
