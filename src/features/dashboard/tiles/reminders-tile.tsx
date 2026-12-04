"use client";

import { AlertTriangle, Bell, CheckCircle2, FileText } from "lucide-react";
import { formatEuro } from "@/lib/money";
import { KIND_EMOJI, dueText, type DocumentKind, type DueLevel } from "@/features/documents/kinds";
import { cn } from "@/lib/utils";
import { TileShell } from "./tile-shell";

export interface RemindersTileData {
  total: number;
  due: { id: string; title: string; kind: DocumentKind; days: number; level: DueLevel; note: string | null; amount: number | null }[];
}

export function RemindersTile({ data }: { data: RemindersTileData }) {
  return (
    <TileShell title="Fristen & Erinnerungen" icon={FileText} accent="bg-accent-documents/12 text-accent-documents" href="/dokumente" hrefLabel="Dokumente">
      {data.due.length === 0 ? (
        <p className="flex items-center gap-2 py-2 text-[14px] text-fg-muted">
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
          {data.total === 0 ? "Noch keine Dokumente abgelegt." : "Nichts fällig in den nächsten zwei Wochen."}
        </p>
      ) : (
        <ul className="grid gap-1.5">
          {data.due.slice(0, 4).map((d) => (
            <li key={d.id} className="flex items-center gap-2.5">
              {d.level === "overdue" ? <AlertTriangle className="size-4 shrink-0 text-danger" aria-hidden /> : <Bell className="size-4 shrink-0 text-warning" aria-hidden />}
              <span className="min-w-0 flex-1 truncate text-[14px]">
                <span aria-hidden>{KIND_EMOJI[d.kind]} </span>
                {d.title}
                {d.amount !== null && <span className="text-fg-muted tabular-nums"> · {formatEuro(d.amount)}</span>}
              </span>
              <span className={cn("shrink-0 text-[13px] font-medium", d.level === "overdue" ? "text-danger" : "text-warning")}>{dueText(d.kind, d.days)}</span>
            </li>
          ))}
          {data.due.length > 4 && <li className="text-[13px] text-fg-muted">+ {data.due.length - 4} weitere</li>}
        </ul>
      )}
    </TileShell>
  );
}
