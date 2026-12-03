"use client";

import { CheckCheck, ListTodo } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { TaskRow, type TaskRowData } from "@/features/household/task-row";
import { TileShell } from "./tile-shell";

export interface TasksTileData {
  today: string;
  tasks: (TaskRowData & { room_id: string | null })[];
  rooms: [string, string][];
}

/** Heute fällige und überfällige Aufgaben – direkt abhakbar. */
export function TasksTile({ data }: { data: TasksTileData }) {
  const rooms = new Map(data.rooms);
  return (
    <TileShell title="Aufgaben heute" icon={ListTodo} accent="bg-accent-household/12 text-accent-household" href="/haushalt" hrefLabel="Haushalt">
      {data.tasks.length === 0 ? (
        <EmptyState icon={CheckCheck} title="Heute ist nichts mehr offen" />
      ) : (
        <div className="-mx-2">
          {data.tasks.slice(0, 6).map((t) => (
            <TaskRow key={`${t.id}-${t.due_date}`} task={t} today={data.today} roomName={t.room_id ? rooms.get(t.room_id) : undefined} showDate />
          ))}
          {data.tasks.length > 6 && <p className="px-2 pt-1 text-[13px] text-fg-muted">+ {data.tasks.length - 6} weitere</p>}
        </div>
      )}
    </TileShell>
  );
}
