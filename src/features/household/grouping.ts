import { addDays } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";

export type DueGroup = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";

export const DUE_GROUP_LABELS: Record<DueGroup, string> = {
  overdue: "Überfällig",
  today: "Heute",
  tomorrow: "Morgen",
  week: "Nächste 7 Tage",
  later: "Später",
  none: "Ohne Datum",
};

export function dueGroup(dueDate: string | null, today: string): DueGroup {
  if (!dueDate) return "none";
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  const t = parsePlainDate(today);
  if (dueDate === formatPlainDate(addDays(t, 1))) return "tomorrow";
  if (dueDate <= formatPlainDate(addDays(t, 7))) return "week";
  return "later";
}

export function groupTasks<T extends { due_date: string | null; priority: string; title: string }>(tasks: T[], today: string) {
  const order: DueGroup[] = ["overdue", "today", "tomorrow", "week", "later", "none"];
  const prio = { high: 0, normal: 1, low: 2 } as Record<string, number>;
  const groups = new Map<DueGroup, T[]>(order.map((g) => [g, []]));
  for (const t of tasks) groups.get(dueGroup(t.due_date, today))!.push(t);
  return order
    .map((g) => ({
      group: g,
      tasks: groups.get(g)!.sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "") || prio[a.priority] - prio[b.priority] || a.title.localeCompare(b.title, "de")),
    }))
    .filter((g) => g.tasks.length > 0);
}
