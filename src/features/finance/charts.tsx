"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Table2 } from "lucide-react";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { monthLabel } from "./contracts";
import type { MonthTotals } from "./data";

// ---------------------------------------------------------------------------
// Budget-Anzeige: Statusfarbe immer zusammen mit Symbol und Text
// ---------------------------------------------------------------------------

export function budgetStatus(spent: number, budget: number, monthProgress: number) {
  const ratio = budget > 0 ? spent / budget : 0;
  if (ratio > 1) return { level: "over" as const, label: `${formatEuro(spent - budget)} überzogen`, ratio };
  // Warnung, wenn deutlich schneller ausgegeben wird als der Monat fortschreitet
  if (ratio >= 0.9 || ratio > monthProgress + 0.15) return { level: "warn" as const, label: `Noch ${formatEuro(budget - spent)}`, ratio };
  return { level: "ok" as const, label: `Noch ${formatEuro(budget - spent)}`, ratio };
}

const STATUS = {
  ok: { icon: CheckCircle2, text: "text-success", bar: "bg-success", word: "im Rahmen" },
  warn: { icon: AlertTriangle, text: "text-warning", bar: "bg-warning", word: "knapp" },
  over: { icon: CircleAlert, text: "text-danger", bar: "bg-danger", word: "überschritten" },
};

export function BudgetMeter({ name, spent, budget, monthProgress, compact = false }: { name: string; spent: number; budget: number; monthProgress: number; compact?: boolean }) {
  const s = budgetStatus(spent, budget, monthProgress);
  const st = STATUS[s.level];
  const Icon = st.icon;
  const pct = Math.min(100, s.ratio * 100);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn("font-medium", compact ? "text-[14px]" : "text-[15px]")}>{name}</span>
        <span className="text-[13px] tabular-nums text-fg-muted">
          {formatEuro(spent)} von {formatEuro(budget, true)}
        </span>
      </div>
      <div
        className="relative h-2.5 overflow-hidden rounded-full bg-surface-3"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={Math.min(spent, budget)}
        aria-label={`${name}: ${formatEuro(spent)} von ${formatEuro(budget)} ausgegeben, ${st.word}`}
      >
        <div className={cn("h-full rounded-full", st.bar)} style={{ width: `${pct}%` }} />
        {/* Markierung: so viel wäre bei gleichmäßigem Ausgeben bis heute „dran“ */}
        <div className="absolute inset-y-0 w-0.5 bg-fg/40" style={{ left: `${Math.min(100, monthProgress * 100)}%` }} aria-hidden />
      </div>
      <p className={cn("flex items-center gap-1 text-[13px] font-medium", st.text)}>
        <Icon className="size-3.5" aria-hidden /> {s.label}
        <span className="font-normal text-fg-muted">· {st.word}</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ausgaben nach Kategorie: horizontale Balken, ein Farbton
// ---------------------------------------------------------------------------

export function CategoryBars({ rows, total }: { rows: { id: string; name: string; amount: number; budget: number | null }[]; total: number }) {
  const max = Math.max(...rows.map((r) => Math.max(r.amount, r.budget ?? 0)), 1);
  return (
    <ul className="grid gap-3" aria-label="Ausgaben nach Kategorie">
      {rows.map((r) => {
        const share = total > 0 ? Math.round((r.amount / total) * 100) : 0;
        return (
          <li key={r.id} className="group grid gap-1" title={`${r.name}: ${formatEuro(r.amount)} (${share} % der Ausgaben)${r.budget ? ` · Budget ${formatEuro(r.budget)}` : ""}`}>
            <div className="flex items-baseline justify-between gap-2 text-[14px]">
              <span className="truncate">{r.name}</span>
              <span className="shrink-0 tabular-nums">
                {formatEuro(r.amount)} <span className="text-[12px] text-fg-muted">{share} %</span>
              </span>
            </div>
            <div className="relative h-2" aria-hidden>
              <div className="h-full rounded-r-[4px] bg-chart-expense transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(1, (r.amount / max) * 100)}%` }} />
              {r.budget !== null && <div className="absolute -inset-y-1 w-0.5 rounded bg-fg" style={{ left: `${(r.budget / max) * 100}%` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Verlauf: Einnahmen und Ausgaben der letzten Monate (gruppierte Säulen)
// ---------------------------------------------------------------------------

export function TrendChart({ data, current }: { data: MonthTotals[]; current: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);
  const active = data.find((d) => d.month === (hover ?? current)) ?? data[data.length - 1];

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-4 text-[13px] text-fg-muted" aria-hidden={asTable}>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-income" /> Einnahmen
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-expense" /> Ausgaben
          </span>
        </div>
        <button type="button" onClick={() => setAsTable((v) => !v)} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] text-fg-muted hover:bg-surface-2" aria-pressed={asTable}>
          <Table2 className="size-4" aria-hidden /> {asTable ? "Diagramm" : "Tabelle"}
        </button>
      </div>

      {asTable ? (
        <table className="w-full text-[14px] tabular-nums">
          <thead>
            <tr className="text-left text-[12px] text-fg-muted">
              <th className="py-1 font-medium">Monat</th>
              <th className="py-1 text-right font-medium">Einnahmen</th>
              <th className="py-1 text-right font-medium">Ausgaben</th>
              <th className="py-1 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month} className="border-t border-border">
                <td className="py-1.5">{monthLabel(d.month, { month: "short", year: "2-digit" })}</td>
                <td className="py-1.5 text-right">{formatEuro(d.income)}</td>
                <td className="py-1.5 text-right">{formatEuro(d.expense)}</td>
                <td className={cn("py-1.5 text-right font-medium", d.income - d.expense < 0 && "text-danger")}>{formatEuro(d.income - d.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          {/* Wert-Anzeige zum gewählten Monat (Hover/Tippen) */}
          <p className="text-[13px] text-fg-muted" aria-live="polite">
            <span className="font-medium text-fg">{monthLabel(active.month)}</span>: {formatEuro(active.income)} ein, {formatEuro(active.expense)} aus, Saldo{" "}
            <span className={cn("font-medium", active.income - active.expense < 0 ? "text-danger" : "text-fg")}>{formatEuro(active.income - active.expense)}</span>
          </p>
          <div className="flex h-36 items-end gap-2 border-b border-border" role="img" aria-label="Einnahmen und Ausgaben der letzten Monate – Werte über „Tabelle“">
            {data.map((d) => (
              <button
                key={d.month}
                type="button"
                className={cn("flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-md pt-1 outline-none focus-visible:bg-surface-2", (hover ?? current) === d.month && "bg-surface-2")}
                onMouseEnter={() => setHover(d.month)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(d.month)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(d.month)}
                aria-label={`${monthLabel(d.month)}: ${formatEuro(d.income)} Einnahmen, ${formatEuro(d.expense)} Ausgaben`}
              >
                <span className="w-[min(40%,14px)] rounded-t-[4px] bg-chart-income" style={{ height: `${(d.income / max) * 100}%`, minHeight: d.income > 0 ? 2 : 0 }} />
                <span className="w-[min(40%,14px)] rounded-t-[4px] bg-chart-expense" style={{ height: `${(d.expense / max) * 100}%`, minHeight: d.expense > 0 ? 2 : 0 }} />
              </button>
            ))}
          </div>
          <div className="-mt-1 flex gap-2 text-center text-[12px] text-fg-muted" aria-hidden>
            {data.map((d) => (
              <span key={d.month} className={cn("flex-1", d.month === current && "font-medium text-fg")}>
                {monthLabel(d.month, { month: "short" })}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
