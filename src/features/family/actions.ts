"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import {
  createFamilySchema,
  familySettingsSchema,
  invitationSchema,
  joinFamilySchema,
  locationSchema,
  memberOverrideSchema,
  memberSchema,
  profileSchema,
  rolePermissionSchema,
} from "./schemas";

const fields = (fd: FormData, ...keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, fd.get(k) ?? undefined]));

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function createFamily(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = createFamilySchema.safeParse(fields(fd, "familyName", "displayName", "color"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", {
    p_name: parsed.data.familyName,
    p_display_name: parsed.data.displayName,
    p_color: parsed.data.color,
  });
  if (error) return { error: friendlyError(error.message) };
  redirect("/");
}

export async function joinFamily(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = joinFamilySchema.safeParse(fields(fd, "code", "displayName"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", {
    p_code: parsed.data.code,
    p_display_name: parsed.data.displayName,
  });
  if (error) return { error: friendlyError(error.message) };
  redirect("/");
}

export async function switchFamily(familyId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Nicht angemeldet." };
  const { error } = await supabase
    .from("profiles")
    .update({ active_family_id: familyId })
    .eq("id", auth.user.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Mitglieder
// ---------------------------------------------------------------------------

export async function saveMember(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const memberId = (fd.get("memberId") as string | null) || null;
  const isSelf = memberId === ctx.member.id;
  if (!hasAccess(ctx.permissions.family, "write") && !isSelf) {
    return { error: "Dafür fehlt dir die Berechtigung." };
  }

  const parsed = memberSchema.safeParse(fields(fd, "displayName", "role", "color", "birthday"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const values = {
    display_name: parsed.data.displayName,
    color: parsed.data.color,
    birthday: parsed.data.birthday,
  };

  const supabase = await createClient();
  if (memberId) {
    const existing = ctx.members.find((m) => m.id === memberId);
    if (!existing) return { error: "Mitglied nicht gefunden." };
    // Rollen werden nur gesendet, wenn sie sich ändern (Trigger prüft Admin-Recht)
    const update = parsed.data.role !== existing.role ? { ...values, role: parsed.data.role } : values;
    const { error } = await supabase.from("family_members").update(update).eq("id", memberId);
    if (error) return { error: friendlyError(error.message) };
  } else {
    const { error } = await supabase
      .from("family_members")
      .insert({ ...values, role: parsed.data.role, family_id: ctx.family.id });
    if (error) return { error: friendlyError(error.message) };
  }

  revalidatePath("/", "layout");
  return { ok: true, message: memberId ? "Änderungen gespeichert" : "Mitglied hinzugefügt" };
}

export async function removeMember(memberId: string): Promise<ActionState> {
  const ctx = await getFamilyContext();
  if (memberId === ctx.member.id) return { error: "Nutze „Familie verlassen“, um dich selbst zu entfernen." };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("family_members")
    .delete({ count: "exact" })
    .eq("id", memberId)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Dafür fehlt dir die Berechtigung." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Mitglied entfernt" };
}

export async function leaveFamily(): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_family", { p_family_id: ctx.family.id });
  if (error) return { error: friendlyError(error.message) };
  redirect("/");
}

// ---------------------------------------------------------------------------
// Einladungen
// ---------------------------------------------------------------------------

export async function createInvitation(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const parsed = invitationSchema.safeParse(fields(fd, "role", "memberId"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.from("family_invitations").insert({
    family_id: ctx.family.id,
    role: parsed.data.role,
    member_id: parsed.data.memberId ?? null,
    created_by: ctx.userId,
  });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/familie");
  return { ok: true, message: "Einladung erstellt" };
}

export async function deleteInvitation(id: string): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("family_invitations")
    .delete()
    .eq("id", id)
    .eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/familie");
  return { ok: true, message: "Einladung widerrufen" };
}

// ---------------------------------------------------------------------------
// Familieneinstellungen
// ---------------------------------------------------------------------------

export async function updateFamilySettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const parsed = familySettingsSchema.safeParse(fields(fd, "name", "timezone", "stateCode", "aiDailyLimit"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("families")
    .update({ name: parsed.data.name, timezone: parsed.data.timezone, state_code: parsed.data.stateCode, ai_daily_limit: parsed.data.aiDailyLimit }, { count: "exact" })
    .eq("id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Dafür fehlt dir die Berechtigung." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Einstellungen gespeichert" };
}

export async function updateFamilyLocation(input: {
  locationName: string;
  latitude: number;
  longitude: number;
} | null): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();

  let values: { location_name: string | null; latitude: number | null; longitude: number | null };
  if (input === null) {
    values = { location_name: null, latitude: null, longitude: null };
  } else {
    const parsed = locationSchema.safeParse(input);
    if (!parsed.success) return { error: "Ungültiger Ort." };
    values = {
      location_name: parsed.data.locationName,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
    };
  }

  const { error, count } = await supabase
    .from("families")
    .update(values, { count: "exact" })
    .eq("id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  if (!count) return { error: "Dafür fehlt dir die Berechtigung." };
  revalidatePath("/", "layout");
  return { ok: true, message: input ? "Wohnort gespeichert" : "Wohnort entfernt" };
}

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const parsed = profileSchema.safeParse(fields(fd, "displayName"));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName })
    .eq("id", ctx.userId);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil gespeichert" };
}

// ---------------------------------------------------------------------------
// Rollen & Berechtigungen (nur Administratoren – zusätzlich per RLS erzwungen)
// ---------------------------------------------------------------------------

export async function setRolePermission(input: {
  role: string;
  module: string;
  access: string;
}): Promise<ActionState> {
  const ctx = await getFamilyContext();
  if (ctx.member.role !== "admin") return { error: "Nur Administratoren können Rollen anpassen." };
  const parsed = rolePermissionSchema.safeParse(input);
  if (!parsed.success) return { error: "Ungültige Eingabe." };

  const supabase = await createClient();
  const { error } = await supabase.from("family_role_permissions").upsert({
    family_id: ctx.family.id,
    role: parsed.data.role,
    module: parsed.data.module,
    access: parsed.data.access,
  });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setMemberOverride(input: {
  memberId: string;
  module: string;
  access: string;
}): Promise<ActionState> {
  const ctx = await getFamilyContext();
  if (ctx.member.role !== "admin") return { error: "Nur Administratoren können Freigaben anpassen." };
  const parsed = memberOverrideSchema.safeParse(input);
  if (!parsed.success) return { error: "Ungültige Eingabe." };
  if (!ctx.members.some((m) => m.id === parsed.data.memberId)) return { error: "Mitglied nicht gefunden." };

  const supabase = await createClient();
  const { error } =
    parsed.data.access === "inherit"
      ? await supabase
          .from("member_permission_overrides")
          .delete()
          .eq("member_id", parsed.data.memberId)
          .eq("module", parsed.data.module)
      : await supabase.from("member_permission_overrides").upsert({
          member_id: parsed.data.memberId,
          family_id: ctx.family.id,
          module: parsed.data.module,
          access: parsed.data.access,
        });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}
