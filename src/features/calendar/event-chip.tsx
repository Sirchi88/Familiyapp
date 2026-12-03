"use client";

import { Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Occurrence } from "./occurrences";

export function occurrenceColor(o: Occurrence, categoryColors: Map<string, string>, memberColors: Map<string, string>) {
  return o.color ?? (o.categoryId ? categoryColors.get(o.categoryId) : undefined) ?? (o.memberIds[0] ? memberColors.get(o.memberIds[0]) : undefined) ?? "#2f6fed";
}

/** Listeneintrag eines Termins (Agenda, Tagesliste, Dashboard). */
export function EventRow({
  occurrence: o,
  color,
  members,
  onClick,
  compact,
}: {
  occurrence: Occurrence;
  color: string;
  members: { id: string; displayName: string; color: string }[];
  onClick?: () => void;
  compact?: boolean;
}) {
  const people = members.filter((m) => o.memberIds.includes(m.id));
  const content = (
    <>
      <span className="mt-0.5 w-1 self-stretch rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <div className="w-14 shrink-0 text-[13px] leading-tight tabular-nums text-fg-muted">
        {o.allDay ? (
          "Ganztägig"
        ) : (
          <>
            <span className="block font-medium text-fg">{o.startTime}</span>
            {!compact && <span className="block">{o.endTime}</span>}
          </>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-[15px] font-medium">
          <span className="truncate">{o.title}</span>
          {o.isRecurring && <Repeat className="size-3.5 shrink-0 text-fg-subtle" aria-label="Wiederholt sich" />}
        </p>
        {(o.location || people.length > 0) && (
          <p className="mt-0.5 flex items-center gap-2 truncate text-[13px] text-fg-muted">
            {people.length > 0 && (
              <span className="flex -space-x-1">
                {people.map((p) => (
                  <span key={p.id} className="size-3 rounded-full ring-2 ring-surface" style={{ backgroundColor: p.color }} title={p.displayName} />
                ))}
              </span>
            )}
            {people.length > 0 && <span className="truncate">{people.map((p) => p.displayName).join(", ")}</span>}
            {o.location && <span className="truncate">· {o.location}</span>}
          </p>
        )}
      </div>
    </>
  );
  const cls = cn("flex w-full items-start gap-3 rounded-md px-2 py-2 text-left", onClick && "hover:bg-surface-2");
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}
