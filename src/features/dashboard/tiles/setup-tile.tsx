import Link from "next/link";
import { Check, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { TileShell } from "./tile-shell";

export interface SetupStep {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

export function SetupTile({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <TileShell title="Einrichtung" icon={ListChecks} accent="bg-accent-household/12 text-accent-household">
      <div className="mb-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length}>
          <div className="h-full rounded-full bg-accent-household transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <span className="text-[13px] font-medium text-fg-muted tabular-nums">
          {done}/{steps.length}
        </span>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.key}>
            <Link
              href={s.href}
              className={cn("flex items-center gap-3 rounded-md px-2 py-2 text-[15px] hover:bg-surface-2", s.done && "text-fg-subtle")}
            >
              <span
                className={cn(
                  "inline-flex size-6 shrink-0 items-center justify-center rounded-full border",
                  s.done ? "border-accent-household bg-accent-household text-white" : "border-border-strong",
                )}
              >
                {s.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
              </span>
              <span className={cn(s.done && "line-through")}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </TileShell>
  );
}
