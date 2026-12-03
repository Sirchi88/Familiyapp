"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext } from "@/lib/family/context";
import { friendlyError, type ActionState } from "@/lib/actions/types";
import { layoutSchema, type TileState } from "./layout";

export async function saveDashboardLayout(tiles: TileState[]): Promise<ActionState> {
  const parsed = layoutSchema.safeParse(tiles);
  if (!parsed.success) return { error: "Ungültiges Layout." };

  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error } = await supabase.from("dashboard_layouts").upsert({
    family_id: ctx.family.id,
    user_id: ctx.userId,
    tiles: parsed.data,
  });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/");
  return { ok: true, message: "Dashboard gespeichert" };
}

export async function resetDashboardLayout(): Promise<ActionState> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("dashboard_layouts")
    .delete()
    .eq("family_id", ctx.family.id)
    .eq("user_id", ctx.userId);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/");
  return { ok: true, message: "Standardansicht wiederhergestellt" };
}
