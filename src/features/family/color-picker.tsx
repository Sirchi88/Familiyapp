"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEMBER_COLORS } from "./constants";

export function ColorPicker({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Farbe">
      <input type="hidden" name={name} value={value} />
      {MEMBER_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={`Farbe ${c}`}
          onClick={() => onChange(c)}
          className={cn(
            "inline-flex size-9 items-center justify-center rounded-full transition-transform active:scale-95",
            value === c && "ring-2 ring-fg ring-offset-2 ring-offset-surface",
          )}
          style={{ backgroundColor: c }}
        >
          {value === c && <Check className="size-4 text-white" aria-hidden />}
        </button>
      ))}
    </div>
  );
}
