"use client";

import { Wallet } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatEuro } from "@/lib/money";
import { BudgetMeter } from "@/features/finance/charts";
import { TileShell } from "./tile-shell";

export interface BudgetTileData {
  monthLabel: string;
  monthProgress: number;
  expense: number;
  income: number;
  budget: { name: string; amount: number; spent: number } | null;
}

export function BudgetTile({ data }: { data: BudgetTileData }) {
  return (
    <TileShell title="Monatsbudget" icon={Wallet} accent="bg-accent-finance/12 text-accent-finance" href="/finanzen" hrefLabel="Finanzen">
      {data.budget ? (
        <div className="grid gap-3">
          <BudgetMeter name={data.budget.name} spent={data.budget.spent} budget={data.budget.amount} monthProgress={data.monthProgress} compact />
          <p className="text-[13px] text-fg-muted">
            {data.monthLabel}: {formatEuro(data.expense)} Ausgaben insgesamt
          </p>
        </div>
      ) : data.expense > 0 || data.income > 0 ? (
        <div>
          <p className="text-[28px] font-semibold leading-none tabular-nums">{formatEuro(data.expense)}</p>
          <p className="mt-1.5 text-[14px] text-fg-muted">Ausgaben im {data.monthLabel}. Lege unter Finanzen ein Budget fest.</p>
        </div>
      ) : (
        <EmptyState icon={Wallet} title="Noch kein Budget" description="Lege unter Finanzen ein Monatsbudget, z. B. für Lebensmittel, fest." />
      )}
    </TileShell>
  );
}
