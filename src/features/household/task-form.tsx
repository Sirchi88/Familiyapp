"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { MemberPicker } from "@/components/shared/member-picker";
import { RecurrenceField } from "@/components/shared/recurrence-field";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/actions/types";
import { deleteTask, saveTask } from "./actions";
import { KIND_LABELS, PRIORITY_LABELS } from "./labels";
import { TASK_KINDS, TASK_PRIORITIES } from "./schemas";

export interface TaskFormValues {
  id?: string;
  title: string;
  description: string;
  kind: (typeof TASK_KINDS)[number];
  priority: (typeof TASK_PRIORITIES)[number];
  roomId: string | null;
  dueDate: string | null;
  recurrenceRule: string | null;
  memberIds: string[];
  points: number;
}

export function TaskForm({
  initial,
  rooms,
  today,
  onDone,
}: {
  initial: TaskFormValues;
  rooms: { id: string; name: string }[];
  today: string;
  onDone: () => void;
}) {
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof TaskFormValues>(k: K, value: TaskFormValues[K]) => setV((p) => ({ ...p, [k]: value }));

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveTask(v);
          setState(res);
          if (res.ok) {
            toast(res.message ?? "Gespeichert");
            onDone();
          } else if (res.error && !res.fieldErrors) toast(res.error, "error");
        });
      }}
    >
      <Field label="Aufgabe" htmlFor="task-title" error={state.fieldErrors?.title}>
        <Input id="task-title" value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="z. B. Bad putzen" autoFocus={!v.id} />
      </Field>

      <Field label="Art" htmlFor="task-kind">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="radiogroup" id="task-kind">
          {TASK_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={v.kind === k}
              onClick={() => set("kind", k)}
              className={cn(
                "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium",
                v.kind === k ? "bg-accent-household text-white" : "bg-surface-2 text-fg-muted",
              )}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Zuständig" htmlFor="task-members">
        <MemberPicker value={v.memberIds} onChange={(ids) => set("memberIds", ids)} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Fällig am" htmlFor="task-due" error={state.fieldErrors?.dueDate}>
          <Input id="task-due" type="date" value={v.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
        </Field>
        <Field label="Raum" htmlFor="task-room">
          <Select id="task-room" value={v.roomId ?? ""} onChange={(e) => set("roomId", e.target.value || null)}>
            <option value="">Kein Raum</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Wiederholung" htmlFor="task-rec" hint={v.recurrenceRule ? "Nach dem Erledigen wird die Aufgabe automatisch neu fällig." : undefined}>
        <RecurrenceField
          id="task-rec"
          value={v.recurrenceRule}
          onChange={(r) => setV((p) => ({ ...p, recurrenceRule: r, dueDate: r && !p.dueDate ? today : p.dueDate }))}
          startDate={v.dueDate ?? today}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Priorität" htmlFor="task-prio">
          <Select id="task-prio" value={v.priority} onChange={(e) => set("priority", e.target.value as TaskFormValues["priority"])}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Punkte" htmlFor="task-points" hint="Für das Belohnungssystem">
          <Input id="task-points" type="number" inputMode="numeric" min={0} max={1000} value={v.points} onChange={(e) => set("points", Math.max(0, Math.min(1000, Number(e.target.value) || 0)))} />
        </Field>
      </div>

      <Field label="Notizen" htmlFor="task-desc">
        <Textarea id="task-desc" value={v.description} onChange={(e) => set("description", e.target.value)} rows={2} />
      </Field>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {v.id ? (
          confirm ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteTask(v.id!);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    onDone();
                  }
                })
              }
            >
              Wirklich löschen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {v.id ? "Speichern" : "Aufgabe erstellen"}
        </Button>
      </div>
    </form>
  );
}
