"use client";

import { Check } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { useFamily } from "@/components/layout/family-provider";

/** Mehrfachauswahl von Familienmitgliedern als gut tippbare Chips. */
export function MemberPicker({
  value,
  onChange,
  label = "Personen",
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
}) {
  const { members } = useFamily();
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {members.map((m) => {
        const active = value.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => toggle(m.id)}
            aria-pressed={active}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full border pl-1 pr-3.5 text-sm font-medium transition-colors",
              active ? "border-transparent text-white" : "border-border bg-surface text-fg-muted",
            )}
            style={active ? { backgroundColor: m.color } : undefined}
          >
            <span
              className={cn("inline-flex size-8 items-center justify-center rounded-full text-[11px] font-semibold", active ? "bg-white/25" : "text-white")}
              style={active ? undefined : { backgroundColor: m.color }}
            >
              {active ? <Check className="size-4" aria-hidden /> : initials(m.displayName)}
            </span>
            {m.displayName}
          </button>
        );
      })}
    </div>
  );
}

/** Einzelauswahl (z. B. Bringen / Abholen) */
export function MemberSelect({
  id,
  value,
  onChange,
  placeholder = "Niemand",
}: {
  id: string;
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
}) {
  const { members } = useFamily();
  return (
    <div className="relative">
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-11 w-full appearance-none rounded-md border border-border bg-surface px-3.5 text-[16px] focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
      >
        <option value="">{placeholder}</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.displayName}
          </option>
        ))}
      </select>
    </div>
  );
}
