"use client";

import { cn } from "@/lib/utils";

/** Segmentierte Reiter (z. B. Liste / Vorrat). */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  tabs,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex gap-1 rounded-lg bg-surface-2 p-1", className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn("h-9 flex-1 rounded-md text-sm font-medium text-fg-muted", value === t.value && "bg-surface text-fg shadow-card")}
        >
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className="ml-1.5 text-fg-subtle tabular-nums">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Filter-Chips (horizontal scrollbar auf Mobilgeräten). */
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; color?: string }[];
  label: string;
}) {
  return (
    <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label={label}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium",
              active ? (o.color ? "text-white" : "bg-fg text-bg") : "bg-surface-2 text-fg-muted",
            )}
            style={active && o.color ? { backgroundColor: o.color } : undefined}
          >
            {!active && o.color && <span className="size-2.5 rounded-full" style={{ backgroundColor: o.color }} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
