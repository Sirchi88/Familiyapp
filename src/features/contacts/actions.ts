"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { contactSchema, type ContactInput } from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };

async function requireWrite() {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.family, "write") ? ctx : null;
}

export async function saveContact(input: ContactInput): Promise<ActionState> {
  const ctx = await requireWrite();
  if (!ctx) return DENIED;
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  if (v.memberId && !ctx.members.some((m) => m.id === v.memberId)) return { error: "Unbekanntes Familienmitglied." };
  const row = {
    name: v.name,
    kind: v.kind,
    role_note: v.roleNote,
    phone: v.phone,
    mobile: v.mobile,
    email: v.email,
    address: v.address,
    website: v.website,
    notes: v.notes,
    member_id: v.memberId,
    favorite: v.favorite,
    share_with_caregivers: v.shareWithCaregivers,
  };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("contacts").update(row).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("contacts").insert({ ...row, family_id: ctx.family.id });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/kontakte");
  return { ok: true, message: v.id ? "Kontakt gespeichert" : `${v.name} gespeichert` };
}

export async function deleteContact(id: string): Promise<ActionState> {
  const ctx = await requireWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/kontakte");
  return { ok: true, message: "Kontakt gelöscht" };
}
