"use client";

import { Cake } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { useFamily } from "@/components/layout/family-provider";
import { formatShortDate, relativeDays, todayIn, upcomingBirthdays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TileShell } from "./tile-shell";

export function BirthdaysTile() {
  const { members, family } = useFamily();
  const list = upcomingBirthdays(members, (m) => m.birthday, todayIn(family.timezone), 366).slice(0, 4);

  return (
    <TileShell title="Geburtstage" icon={Cake} accent="bg-accent-family/12 text-accent-family" href="/familie" hrefLabel="Familie">
      {list.length === 0 ? (
        <EmptyState icon={Cake} title="Keine Geburtstage hinterlegt" description="Trage Geburtstage im Familienbereich ein." />
      ) : (
        <ul className="grid gap-1">
          {list.map(({ item, date, daysUntil, turnsAge }) => (
            <li key={item.id} className={cn("flex items-center gap-3 rounded-md px-2 py-2", daysUntil === 0 && "bg-accent-family/10")}>
              <Avatar name={item.displayName} color={item.color} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">{item.displayName}</p>
                <p className="text-[13px] text-fg-muted">
                  {formatShortDate(date)} · wird {turnsAge}
                </p>
              </div>
              <span className={cn("text-[13px] font-medium", daysUntil <= 7 ? "text-accent-family" : "text-fg-subtle")}>
                {daysUntil === 0 ? "🎉 Heute" : relativeDays(daysUntil)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </TileShell>
  );
}
