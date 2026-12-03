"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, parsePlainDate, todayIn } from "@/lib/dates";
import { nextOccurrence, parseRule } from "@/lib/recurrence";
import { roomInputSchema, taskInputSchema, type RoomInput, type TaskInput } from "./schemas";

function revalidateHousehold() {
  revalidatePath("/haushalt");
  revalidatePath("/");
}

async function requireHouseholdWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.household, "write") ? ctx : null;
}

export async function saveTask(input: TaskInput): Promise<ActionState> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const parsed = taskInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  if (!v.memberIds.every((id) => ctx.members.some((m) => m.id === id))) return { error: "Unbekanntes Familienmitglied." };

  const supabase = await createClient();
  const values = {
    family_id: ctx.family.id,
    title: v.title,
    description: v.description || null,
    kind: v.kind,
    priority: v.priority,
    room_id: v.roomId,
    due_date: v.dueDate,
    recurrence_rule: v.recurrenceRule,
    points: v.points,
  };

  let taskId = v.id;
  if (taskId) {
    const { error, count } = await supabase.from("tasks").update(values, { count: "exact" }).eq("id", taskId).eq("family_id", ctx.family.id);
    if (error) return { error: friendlyError(error.message) };
    if (!count) return { error: "Aufgabe nicht gefunden." };
  } else {
    const { data, error } = await supabase.from("tasks").insert({ ...values, created_by: ctx.userId }).select("id").single();
    if (error) return { error: friendlyError(error.message) };
    taskId = data.id;
  }

  const del = await supabase.from("task_assignments").delete().eq("task_id", taskId);
  if (del.error) return { error: friendlyError(del.error.message) };
  if (v.memberIds.length) {
    const ins = await supabase
      .from("task_assignments")
      .insert(v.memberIds.map((member_id) => ({ task_id: taskId!, member_id, family_id: ctx.family.id })));
    if (ins.error) return { error: friendlyError(ins.error.message) };
  }

  revalidateHousehold();
  return { ok: true, message: v.id ? "Aufgabe gespeichert" : "Aufgabe erstellt" };
}

/** Erledigen – bei wiederkehrenden Aufgaben wird der nächste Termin berechnet. */
export async function completeTask(taskId: string): Promise<ActionState & { nextDue?: string | null }> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const supabase = await createClient();
  const { data: task } = await supabase
    .from("tasks")
    .select("id, due_date, recurrence_rule")
    .eq("id", taskId)
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  if (!task) return { error: "Aufgabe nicht gefunden." };

  let nextDue: string | null = null;
  if (task.recurrence_rule && task.due_date) {
    try {
      const rule = parseRule(task.recurrence_rule);
      const today = formatPlainDate(todayIn(ctx.family.timezone));
      // Nächster Termin nach heute bzw. nach dem bisherigen Fälligkeitstag
      const after = parsePlainDate(task.due_date > today ? task.due_date : today);
      const next = nextOccurrence(rule, parsePlainDate(task.due_date), after);
      nextDue = next ? formatPlainDate(next) : null;
    } catch {
      nextDue = null;
    }
  }

  const { error } = await supabase.rpc("complete_task", { p_task_id: taskId, p_next_due: nextDue ?? undefined });
  if (error) return { error: friendlyError(error.message) };
  revalidateHousehold();
  return { ok: true, nextDue };
}

export async function reopenTask(taskId: string): Promise<ActionState> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_task", { p_task_id: taskId });
  if (error) return { error: friendlyError(error.message) };
  revalidateHousehold();
  return { ok: true };
}

export async function deleteTask(taskId: string): Promise<ActionState> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateHousehold();
  return { ok: true, message: "Aufgabe gelöscht" };
}

export async function saveRoom(input: RoomInput): Promise<ActionState> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const parsed = roomInputSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const supabase = await createClient();
  const values = { family_id: ctx.family.id, name: v.name, icon: v.icon, notes: v.notes || null };
  if (v.id) {
    const { error } = await supabase.from("rooms").update(values).eq("id", v.id).eq("family_id", ctx.family.id);
    if (error) return { error: friendlyError(error.message) };
  } else {
    const { count } = await supabase.from("rooms").select("id", { count: "exact", head: true }).eq("family_id", ctx.family.id);
    const { error } = await supabase.from("rooms").insert({ ...values, sort: (count ?? 0) + 1 });
    if (error) return { error: friendlyError(error.message) };
  }
  revalidateHousehold();
  return { ok: true, message: v.id ? "Raum gespeichert" : "Raum angelegt" };
}

export async function deleteRoom(roomId: string): Promise<ActionState> {
  const ctx = await requireHouseholdWrite();
  if (!ctx) return { error: "Dafür fehlt dir die Berechtigung." };
  const supabase = await createClient();
  const { error } = await supabase.from("rooms").delete().eq("id", roomId).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateHousehold();
  return { ok: true, message: "Raum gelöscht – Aufgaben bleiben erhalten" };
}
