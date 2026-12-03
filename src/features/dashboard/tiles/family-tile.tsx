"use client";

import { UsersRound } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useFamily } from "@/components/layout/family-provider";
import { ROLE_LABELS } from "@/lib/modules";
import { TileShell } from "./tile-shell";

export function FamilyTile() {
  const { members } = useFamily();
  return (
    <TileShell title="Familie" icon={UsersRound} accent="bg-accent-family/12 text-accent-family" href="/familie" hrefLabel="Verwalten">
      <ul className="grid grid-cols-2 gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2.5 rounded-md bg-surface-2/60 px-2.5 py-2">
            <Avatar name={m.displayName} color={m.color} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{m.displayName}</p>
              <p className="truncate text-[12px] text-fg-muted">{ROLE_LABELS[m.role]}</p>
            </div>
          </li>
        ))}
      </ul>
    </TileShell>
  );
}
