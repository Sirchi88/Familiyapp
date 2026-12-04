"use client";

import Link from "next/link";
import { AlertTriangle, ShoppingCart } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatQuantity } from "@/lib/quantities";
import { TileShell } from "./tile-shell";

export interface ShoppingTileData {
  open: { id: string; name: string; quantity: number | null; unit: string | null }[];
  inCart: number;
  low: number;
  expiring: number;
}

export function ShoppingTile({ data }: { data: ShoppingTileData }) {
  return (
    <TileShell title="Einkauf" icon={ShoppingCart} accent="bg-accent-shopping/12 text-accent-shopping" href="/einkauf" hrefLabel="Liste">
      {data.open.length === 0 && data.low === 0 && data.expiring === 0 ? (
        <EmptyState icon={ShoppingCart} title="Die Einkaufsliste ist leer" />
      ) : (
        <div className="grid gap-3">
          {data.open.length > 0 && (
            <div>
              <p className="text-[28px] font-semibold leading-none tabular-nums">
                {data.open.length}
                <span className="ml-1.5 text-[15px] font-normal text-fg-muted">offen{data.inCart ? ` · ${data.inCart} im Wagen` : ""}</span>
              </p>
              <p className="mt-2 line-clamp-2 text-[14px] text-fg-muted">
                {data.open
                  .slice(0, 8)
                  .map((i) => [formatQuantity(i.quantity, i.unit), i.name].filter(Boolean).join(" "))
                  .join(" · ")}
              </p>
            </div>
          )}
          {(data.low > 0 || data.expiring > 0) && (
            <Link href="/einkauf?tab=vorrat" className="flex items-center gap-2 rounded-md bg-warning/10 px-2.5 py-2 text-[13px] font-medium text-warning">
              <AlertTriangle className="size-4" aria-hidden />
              {[data.low > 0 && `${data.low} Vorräte knapp`, data.expiring > 0 && `${data.expiring} laufen bald ab`].filter(Boolean).join(" · ")}
            </Link>
          )}
        </div>
      )}
    </TileShell>
  );
}
