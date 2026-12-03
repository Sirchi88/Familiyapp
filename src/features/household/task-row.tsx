"use client";

import { useOptimistic, useTransition } from "react";
import { Check, Flag, Link2, Repeat, Star } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { dayLabel } from "@/features/calendar/view-utils";
import { completeTask, reopenTask } from "./actions";
import { KIND_ICONS } from "./labels";

export interface TaskRowData {
  id: string;
  title: string;
  kind: "task" | "cleaning" | "plants" | "maintenance" | "project";
  priority: "low" | "normal" | "high";
  status: "open" | "done";
  due_date: string | null;
  recurrence_rule: string | null;
  points: number;
  source_event_id: string | null;
  member_ids: string[];
}

export function TaskRow({
  task,
  roomName,
  today,
  onOpen,
  showDate = true,
}: {
  task: TaskRowData;
  roomName?: string;
  today: string;
  onOpen?: () => void;
  showDate?: boolean;
}) {
  const { members, permissions } = useFamily();
  const toast = useToast();
  const canWrite = hasAccess(permissions.household, "write");
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic(task.status === "done");
  const people = members.filter((m) => task.member_ids.includes(m.id));
  const KindIcon = KIND_ICONS[task.kind];
  const overdue = task.status === "open" && task.due_date !== null && task.due_date < today;

  const toggle = () =>
    start(async () => {
      setDone(!done);
      const res: { error?: string; nextDue?: string | null } = done ? await reopenTask(task.id) : await completeTask(task.id);
      if (res.error) toast(res.error, "error");
      else if (!done) {
        const next = res.nextDue ?? null;
        toast(next ? `Erledigt – wieder fällig am ${dayLabel(next, { day: "numeric", month: "short" })}` : "Erledigt");
      }
    });

  return (
    <div className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2/60">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${task.title} ${done ? "wieder öffnen" : "erledigen"}`}
        disabled={!canWrite}
        onClick={toggle}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
          done ? "border-accent-household bg-accent-household text-white" : "border-border-strong hover:border-accent-household",
          task.priority === "high" && !done && "border-danger",
        )}
      >
        {done && <Check className="size-4" strokeWidth={3} aria-hidden />}
      </button>
      <button type="button" onClick={onOpen} disabled={!onOpen} className="min-w-0 flex-1 text-left">
        <p className={cn("flex items-center gap-1.5 text-[15px] font-medium", done && "text-fg-subtle line-through")}>
          <span className="truncate">{task.title}</span>
          {task.priority === "high" && !done && <Flag className="size-3.5 shrink-0 text-danger" aria-label="Hohe Priorität" />}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-fg-muted">
          {task.kind !== "task" && (
            <span className="inline-flex items-center gap-1">
              <KindIcon className="size-3.5" aria-hidden />
            </span>
          )}
          {showDate && task.due_date && (
            <span className={cn(overdue && "font-medium text-danger")}>
              {task.due_date === today ? "Heute" : dayLabel(task.due_date, { weekday: "short", day: "numeric", month: "short" })}
            </span>
          )}
          {roomName && <span>{roomName}</span>}
          {task.recurrence_rule && <Repeat className="size-3.5" aria-label="Wiederkehrend" />}
          {task.source_event_id && <Link2 className="size-3.5" aria-label="Aus einem Termin" />}
          {task.points > 0 && (
            <span className="inline-flex items-center gap-0.5 text-accent-meals">
              <Star className="size-3.5" aria-hidden /> {task.points}
            </span>
          )}
        </p>
      </button>
      {people.length > 0 && (
        <div className="flex -space-x-2">
          {people.slice(0, 3).map((p) => (
            <Avatar key={p.id} name={p.displayName} color={p.color} size="xs" />
          ))}
        </div>
      )}
    </div>
  );
}
