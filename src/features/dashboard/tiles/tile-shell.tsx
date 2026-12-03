import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function TileShell({
  title,
  icon: Icon,
  accent,
  href,
  hrefLabel,
  children,
  className,
}: {
  title: string;
  icon: LucideIcon;
  /** Tailwind-Klassen für Hintergrund + Text des Icon-Badges */
  accent: string;
  href?: string;
  hrefLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex h-full flex-col", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className={cn("inline-flex size-7 items-center justify-center rounded-md", accent)}>
            <Icon className="size-4" aria-hidden />
          </span>
          <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        </div>
        {href && (
          <Link href={href} className="-mr-1 inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[13px] font-medium text-fg-muted hover:text-fg">
            {hrefLabel ?? "Alle"}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">{children}</div>
    </Card>
  );
}
