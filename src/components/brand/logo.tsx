import { cn } from "@/lib/utils";

/** Wort-Bild-Marke: vier Quadrate als Symbol für die verbundenen Familienbereiche. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-fg" />
      <rect x="8" y="8" width="7" height="7" rx="2" fill="#5b8ff9" />
      <rect x="17" y="8" width="7" height="7" rx="2" fill="#f59342" />
      <rect x="8" y="17" width="7" height="7" rx="2" fill="#2dc4be" />
      <rect x="17" y="17" width="7" height="7" rx="3.5" fill="#a78bfa" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">Family Hub</span>
    </span>
  );
}
