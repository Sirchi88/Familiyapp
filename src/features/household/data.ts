import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";

export interface TaskView {
  id: string;
  title: string;
  description: string | null;
  kind: "task" | "cleaning" | "plants" | "maintenance" | "project";
  priority: "low" | "normal" | "high";
  status: "open" | "done";
  room_id: string | null;
  due_date: string | null;
  recurrence_rule: string | null;
  points: number;
  source_event_id: string | null;
  completed_at: string | null;
  completed_by: string | null;
  member_ids: string[];
}

const COLUMNS =
  "id, title, description, kind, priority, status, room_id, due_date, recurrence_rule, points, source_event_id, completed_at, completed_by, task_assignments(member_id)";

type Row = Omit<TaskView, "member_ids"> & { task_assignments: { member_id: string }[] };
const toView = ({ task_assignments, ...rest }: Row): TaskView => ({ ...rest, member_ids: task_assignments.map((a) => a.member_id) });

export async function loadOpenTasks(ctx: FamilyContext): Promise<TaskView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").select(COLUMNS).eq("family_id", ctx.family.id).eq("status", "open").limit(1000);
  if (error) throw error;
  return (data as unknown as Row[]).map(toView);
}

export async function loadRecentlyDone(ctx: FamilyContext, limit = 20): Promise<TaskView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(COLUMNS)
    .eq("family_id", ctx.family.id)
    .eq("status", "done")
    .order("completed_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data as unknown as Row[]).map(toView);
}

export async function loadCompletionHistory(ctx: FamilyContext, limit = 30) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("task_completions")
    .select("id, completed_at, member_id, points, tasks(title)")
    .eq("family_id", ctx.family.id)
    .order("completed_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((c) => ({
    id: c.id,
    completedAt: c.completed_at,
    memberId: c.member_id,
    points: c.points,
    title: c.tasks?.title ?? "Gelöschte Aufgabe",
  }));
}

export async function loadRooms(ctx: FamilyContext) {
  const supabase = await createClient();
  const { data } = await supabase.from("rooms").select("id, name, icon, notes, sort").eq("family_id", ctx.family.id).order("sort").order("name");
  return data ?? [];
}

export type RoomView = Awaited<ReturnType<typeof loadRooms>>[number];
export type CompletionView = Awaited<ReturnType<typeof loadCompletionHistory>>[number];
