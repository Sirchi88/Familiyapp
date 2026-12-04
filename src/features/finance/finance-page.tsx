"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, FileUp, PiggyBank, Plus, Receipt, Repeat, Search, Target, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { FilterChips, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { formatEuro, parseAmount, sumAmounts } from "@/lib/money";
import { cn } from "@/lib/utils";
import { dayLabel } from "@/features/calendar/view-utils";
import { bookDueRecurring, depositGoal } from "./actions";
import { BudgetMeter, CategoryBars, TrendChart } from "./charts";
import { INTERVAL_LABELS, monthLabel, monthRange, monthlyEquivalent, noticeStatus, shiftMonth } from "./contracts";
import { CsvImport } from "./csv-import";
import type { BudgetView, CategoryView, GoalView, MonthTotals, RecurringView, TransactionView } from "./data";
import { BudgetForm, GoalForm, RecurringForm, TransactionForm } from "./forms";

export type FinanceTab = "uebersicht" | "buchungen" | "fixkosten" | "sparziele";

type SheetState =
  | { mode: "tx"; item?: TransactionView }
  | { mode: "budget"; categoryId?: string }
  | { mode: "recurring"; item?: RecurringView }
  | { mode: "goal"; item?: GoalView }
  | { mode: "deposit"; item: GoalView }
  | { mode: "import" }
  | null;

interface Props {
  tab: FinanceTab;
  month: string;
  today: string;
  categories: CategoryView[];
  transactions: TransactionView[];
  trend: MonthTotals[];
  recurring: RecurringView[];
  budgets: BudgetView[];
  goals: GoalView[];
}

/** Anteil des Monats, der bis heute vergangen ist (für die Budget-Markierung). */
function monthProgress(month: string, today: string) {
  const { to } = monthRange(month);
  if (today > to) return 1;
  if (today.slice(0, 7) < month) return 0;
  return Number(today.slice(8, 10)) / Number(to.slice(8, 10));
}

export function FinancePage(props: Props) {
  const { tab, month, today, categories, budgets, goals, recurring } = props;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { permissions } = useFamily();
  const canWrite = hasAccess(permissions.finance, "write");
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = () => {
    setSheet(null);
    router.refresh();
  };
  const go = (patch: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) sp.delete(k);
      else sp.set(k, v);
    }
    router.push(`${pathname}?${sp.toString()}`, { scroll: false });
  };
  const due = recurring.filter((r) => r.active && r.nextDue <= today);

  const actions =
    canWrite &&
    (tab === "fixkosten" ? (
      <Button size="sm" onClick={() => setSheet({ mode: "recurring" })}>
        <Plus className="size-4" aria-hidden /> Fixkosten
      </Button>
    ) : tab === "sparziele" ? (
      <Button size="sm" onClick={() => setSheet({ mode: "goal" })}>
        <Plus className="size-4" aria-hidden /> Sparziel
      </Button>
    ) : (
      <>
        {tab === "buchungen" && (
          <Button size="sm" variant="outline" onClick={() => setSheet({ mode: "import" })} aria-label="CSV importieren">
            <FileUp className="size-4" aria-hidden /> <span className="hidden sm:inline">Import</span>
          </Button>
        )}
        <Button size="sm" onClick={() => setSheet({ mode: "tx" })}>
          <Plus className="size-4" aria-hidden /> Buchung
        </Button>
      </>
    ));

  return (
    <div>
      <PageHeader title="Finanzen" description="Haushaltsbuch, Budgets und Fixkosten" actions={actions} />
      <SegmentedTabs
        value={tab}
        onChange={(t) => go({ tab: t })}
        tabs={[
          { value: "uebersicht", label: "Übersicht" },
          { value: "buchungen", label: "Buchungen" },
          { value: "fixkosten", label: "Fixkosten", count: due.length },
          { value: "sparziele", label: "Sparen" },
        ]}
      />

      {(tab === "uebersicht" || tab === "buchungen") && <MonthNav month={month} today={today} onChange={(m) => go({ monat: m === today.slice(0, 7) ? null : m })} />}

      {tab === "uebersicht" && <Overview {...props} canWrite={canWrite} due={due} onSheet={setSheet} onTab={(t) => go({ tab: t })} />}
      {tab === "buchungen" && <TransactionList {...props} canWrite={canWrite} onSheet={setSheet} />}
      {tab === "fixkosten" && <RecurringList recurring={recurring} categories={categories} today={today} due={due} canWrite={canWrite} onSheet={setSheet} />}
      {tab === "sparziele" && <GoalList goals={goals} today={today} canWrite={canWrite} onSheet={setSheet} />}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "tx" && (
          <SheetContent title={sheet.item ? "Buchung bearbeiten" : "Neue Buchung"}>
            <TransactionForm item={sheet.item} categories={categories} today={today} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "budget" && (
          <SheetContent title="Monatsbudget" description="Wie viel darf pro Monat in dieser Kategorie ausgegeben werden?">
            <BudgetForm categories={categories} budgets={budgets} initialCategoryId={sheet.categoryId} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "recurring" && (
          <SheetContent title={sheet.item ? "Fixkosten bearbeiten" : "Fixkosten oder Vertrag"}>
            <RecurringForm item={sheet.item} categories={categories} today={today} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "goal" && (
          <SheetContent title={sheet.item ? "Sparziel bearbeiten" : "Neues Sparziel"}>
            <GoalForm item={sheet.item} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "deposit" && (
          <SheetContent title={sheet.item.name} description={`${formatEuro(sheet.item.savedAmount)} von ${formatEuro(sheet.item.targetAmount)} gespart`}>
            <DepositForm goal={sheet.item} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "import" && (
          <SheetContent title="Kontoauszug importieren (CSV)" className="sm:max-w-2xl">
            <CsvImport categories={categories} onDone={close} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function MonthNav({ month, today, onChange }: { month: string; today: string; onChange: (m: string) => void }) {
  const current = today.slice(0, 7);
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <button type="button" aria-label="Vorheriger Monat" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-surface-2" onClick={() => onChange(shiftMonth(month, -1))}>
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <div className="flex items-center gap-2">
        <h2 className="text-[17px] font-semibold capitalize">{monthLabel(month)}</h2>
        {month !== current && (
          <button type="button" className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-fg-muted" onClick={() => onChange(current)}>
            Heute
          </button>
        )}
      </div>
      <button type="button" aria-label="Nächster Monat" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-surface-2" onClick={() => onChange(shiftMonth(month, 1))}>
        <ChevronRight className="size-5" aria-hidden />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Übersicht
// ---------------------------------------------------------------------------

function Overview({
  month,
  today,
  categories,
  transactions,
  trend,
  recurring,
  budgets,
  canWrite,
  due,
  onSheet,
  onTab,
}: Props & { canWrite: boolean; due: RecurringView[]; onSheet: (s: SheetState) => void; onTab: (t: FinanceTab) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [booking, startBooking] = useTransition();
  const income = sumAmounts(transactions.filter((t) => t.kind === "income").map((t) => t.amount));
  const expense = sumAmounts(transactions.filter((t) => t.kind === "expense").map((t) => t.amount));
  const balance = Math.round((income - expense) * 100) / 100;
  const progress = monthProgress(month, today);
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const budgetBy = new Map(budgets.map((b) => [b.categoryId, b.amount]));

  const spentBy = new Map<string, number[]>();
  for (const t of transactions.filter((t) => t.kind === "expense")) {
    const k = t.categoryId ?? "none";
    spentBy.set(k, [...(spentBy.get(k) ?? []), t.amount]);
  }
  const catRows = [...spentBy]
    .map(([id, values]) => ({ id, name: id === "none" ? "Ohne Kategorie" : (catName.get(id) ?? "Unbekannt"), amount: sumAmounts(values), budget: budgetBy.get(id) ?? null }))
    .sort((a, b) => b.amount - a.amount);
  const warnings = recurring
    .map((r) => ({ r, s: r.active ? noticeStatus(r.contractEnd, r.noticeDays, today) : null }))
    .filter((x): x is { r: RecurringView; s: NonNullable<typeof x.s> } => x.s !== null && (x.s.level === "urgent" || x.s.level === "soon"));
  const hasData = transactions.length > 0 || trend.some((t) => t.income > 0 || t.expense > 0);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Einnahmen", value: income, tone: "" },
          { label: "Ausgaben", value: expense, tone: "" },
          { label: "Saldo", value: balance, tone: balance < 0 ? "text-danger" : "text-success" },
        ].map((k) => (
          <Card key={k.label} className="px-3 py-3 sm:px-4">
            <p className="text-[12px] text-fg-muted">{k.label}</p>
            <p className={cn("mt-0.5 truncate text-[17px] font-semibold tabular-nums sm:text-xl", k.tone)}>{formatEuro(k.value, Math.abs(k.value) >= 10000)}</p>
          </Card>
        ))}
      </div>

      {canWrite && due.length > 0 && (
        <Card className="flex items-center justify-between gap-3 border-accent-finance/40 bg-accent-finance/5 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[15px] font-medium">
              {due.length} {due.length === 1 ? "Fixkosten-Zahlung ist" : "Fixkosten-Zahlungen sind"} fällig
            </p>
            <p className="truncate text-[13px] text-fg-muted">{due.map((d) => d.name).join(", ")}</p>
          </div>
          <Button
            size="sm"
            loading={booking}
            onClick={() =>
              startBooking(async () => {
                const res = await bookDueRecurring();
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gebucht");
                  router.refresh();
                }
              })
            }
          >
            Buchen
          </Button>
        </Card>
      )}

      {warnings.map(({ r, s }) => (
        <Card key={r.id} className="flex items-center gap-3 px-4 py-3">
          <AlertTriangle className={cn("size-5 shrink-0", s.level === "urgent" ? "text-danger" : "text-warning")} aria-hidden />
          <p className="min-w-0 flex-1 text-[14px]">
            <span className="font-medium">{r.name}</span>: kündbar bis {dayLabel(s.deadline, { day: "numeric", month: "long", year: "numeric" })}{" "}
            <span className="text-fg-muted">({s.daysLeft === 0 ? "heute" : `noch ${s.daysLeft} Tage`})</span>
          </p>
          <Button size="sm" variant="ghost" onClick={() => onTab("fixkosten")}>
            Ansehen
          </Button>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Budgets</CardTitle>
          {canWrite && budgets.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => onSheet({ mode: "budget" })}>
              <Plus className="size-4" aria-hidden /> Budget
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-4">
          {budgets.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Noch kein Monatsbudget"
              description="Lege fest, wie viel ihr pro Monat z. B. für Lebensmittel ausgeben wollt."
              action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "budget" })}>Budget für Lebensmittel festlegen</Button>}
            />
          ) : (
            budgets
              .map((b) => ({ b, name: catName.get(b.categoryId) ?? "Kategorie", spent: sumAmounts(spentBy.get(b.categoryId) ?? []) }))
              .sort((x, y) => (categories.find((c) => c.id === x.b.categoryId)?.key === "groceries" ? -1 : y.spent / y.b.amount - x.spent / x.b.amount))
              .map(({ b, name, spent }) =>
                canWrite ? (
                  <button key={b.categoryId} type="button" className="-mx-2 rounded-lg px-2 py-1 text-left hover:bg-surface-2" onClick={() => onSheet({ mode: "budget", categoryId: b.categoryId })} aria-label={`Budget ${name} bearbeiten`}>
                    <BudgetMeter name={name} spent={spent} budget={b.amount} monthProgress={progress} />
                  </button>
                ) : (
                  <BudgetMeter key={b.categoryId} name={name} spent={spent} budget={b.amount} monthProgress={progress} />
                ),
              )
          )}
          {budgets.length > 0 && progress > 0 && progress < 1 && <p className="text-[12px] text-fg-subtle">Der senkrechte Strich zeigt, wie weit der Monat fortgeschritten ist.</p>}
        </CardContent>
      </Card>

      {!hasData ? (
        <Card>
          <EmptyState
            icon={Receipt}
            title="Noch keine Buchungen"
            description="Erfasse Ausgaben und Einnahmen von Hand, beim Abschließen des Einkaufs oder optional per CSV-Datei aus dem Online-Banking."
            action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "tx" })}>Erste Buchung erfassen</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Ausgaben nach Kategorie</CardTitle>
            </CardHeader>
            <CardContent>
              {catRows.length === 0 ? <p className="text-sm text-fg-muted">In diesem Monat keine Ausgaben.</p> : <CategoryBars rows={catRows} total={expense} />}
              {catRows.some((r) => r.budget !== null) && <p className="mt-3 text-[12px] text-fg-subtle">Strich = Monatsbudget der Kategorie</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Verlauf (6 Monate)</CardTitle>
            </CardHeader>
            <CardContent>
              <TrendChart data={trend} current={month} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Buchungen
// ---------------------------------------------------------------------------

function TransactionList({ transactions, categories, canWrite, onSheet }: Props & { canWrite: boolean; onSheet: (s: SheetState) => void }) {
  const { members } = useFamily();
  const [kind, setKind] = useState<"all" | "expense" | "income">("all");
  const [query, setQuery] = useState("");
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const memberName = new Map(members.map((m) => [m.id, m.displayName]));
  const q = query.trim().toLowerCase();
  const list = transactions.filter(
    (t) =>
      (kind === "all" || t.kind === kind) &&
      (!q || [t.description, t.counterparty ?? "", catName.get(t.categoryId ?? "") ?? ""].some((s) => s.toLowerCase().includes(q))),
  );
  const byDate = new Map<string, TransactionView[]>();
  for (const t of list) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);

  if (transactions.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Receipt}
          title="Keine Buchungen in diesem Monat"
          description="Erfasse eine Ausgabe oder Einnahme. Optional kannst du Umsätze als CSV-Datei aus dem Online-Banking importieren."
          action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "tx" })}>Buchung erfassen</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <Input aria-label="Buchungen durchsuchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" />
      </div>
      <FilterChips
        label="Art"
        value={kind}
        onChange={setKind}
        options={[
          { value: "all", label: "Alle" },
          { value: "expense", label: "Ausgaben" },
          { value: "income", label: "Einnahmen" },
        ]}
      />
      {list.length === 0 && <p className="py-6 text-center text-sm text-fg-muted">Keine passenden Buchungen.</p>}
      {[...byDate].map(([date, items]) => (
        <section key={date} aria-label={dayLabel(date)}>
          <h3 className="mb-1.5 px-1 text-[13px] font-medium text-fg-muted">{dayLabel(date, { weekday: "short", day: "numeric", month: "long" })}</h3>
          <Card className="divide-y divide-border">
            {items.map((t) => {
              const content = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{t.description}</span>
                    <span className="block truncate text-[12px] text-fg-muted">
                      {[catName.get(t.categoryId ?? "") ?? "Ohne Kategorie", t.counterparty, t.memberId ? memberName.get(t.memberId) : null, t.source === "csv" ? "CSV" : t.source === "recurring" ? "Fixkosten" : t.source === "shopping" ? "Einkauf" : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-[15px] font-medium tabular-nums", t.kind === "income" && "text-success")}>
                    {t.kind === "income" ? "+" : "−"}
                    {formatEuro(t.amount)}
                  </span>
                </>
              );
              return canWrite ? (
                <button key={t.id} type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2" onClick={() => onSheet({ mode: "tx", item: t })}>
                  {content}
                </button>
              ) : (
                <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                  {content}
                </div>
              );
            })}
          </Card>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fixkosten & Verträge
// ---------------------------------------------------------------------------

function RecurringList({
  recurring,
  categories,
  today,
  due,
  canWrite,
  onSheet,
}: {
  recurring: RecurringView[];
  categories: CategoryView[];
  today: string;
  due: RecurringView[];
  canWrite: boolean;
  onSheet: (s: SheetState) => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const active = recurring.filter((r) => r.active);
  const monthlyOut = sumAmounts(active.filter((r) => r.kind === "expense").map((r) => monthlyEquivalent(r.amount, r.interval)));
  const monthlyIn = sumAmounts(active.filter((r) => r.kind === "income").map((r) => monthlyEquivalent(r.amount, r.interval)));

  if (recurring.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Repeat}
          title="Noch keine Fixkosten"
          description="Miete, Strom, Versicherungen, Abos oder Gehalt: einmal anlegen, dann mit einem Klick buchen. Kündigungsfristen werden überwacht."
          action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "recurring" })}>Fixkosten anlegen</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2">
        <Card className="px-4 py-3">
          <p className="text-[12px] text-fg-muted">Fixe Ausgaben / Monat</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums">{formatEuro(monthlyOut)}</p>
        </Card>
        <Card className="px-4 py-3">
          <p className="text-[12px] text-fg-muted">Feste Einnahmen / Monat</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums">{formatEuro(monthlyIn)}</p>
        </Card>
      </div>

      {canWrite && due.length > 0 && (
        <Button
          variant="outline"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await bookDueRecurring();
              if (res.error) toast(res.error, "error");
              else {
                toast(res.message ?? "Gebucht");
                router.refresh();
              }
            })
          }
        >
          <CalendarClock className="size-4" aria-hidden /> {due.length} fällige {due.length === 1 ? "Zahlung" : "Zahlungen"} jetzt buchen
        </Button>
      )}

      <Card className="divide-y divide-border">
        {recurring.map((r) => {
          const notice = noticeStatus(r.contractEnd, r.noticeDays, today);
          const isDue = r.active && r.nextDue <= today;
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={cn("truncate text-[15px]", !r.active && "text-fg-muted line-through")}>{r.name}</span>
                  {isDue && <Badge tone="info">fällig</Badge>}
                  {notice?.level === "urgent" && <Badge tone="danger">Kündigung bis {dayLabel(notice.deadline, { day: "numeric", month: "short" })}</Badge>}
                  {notice?.level === "soon" && <Badge tone="warning">Kündigung bis {dayLabel(notice.deadline, { day: "numeric", month: "short" })}</Badge>}
                  {notice?.level === "passed" && r.contractEnd && r.contractEnd >= today && <Badge>verlängert sich</Badge>}
                </span>
                <span className="block truncate text-[12px] text-fg-muted">
                  {[INTERVAL_LABELS[r.interval], r.active ? `nächste ${dayLabel(r.nextDue, { day: "numeric", month: "short" })}` : "pausiert", catName.get(r.categoryId ?? ""), r.provider].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className={cn("shrink-0 text-right text-[15px] font-medium tabular-nums", r.kind === "income" && "text-success")}>
                {r.kind === "income" ? "+" : "−"}
                {formatEuro(r.amount)}
              </span>
            </>
          );
          return canWrite ? (
            <button key={r.id} type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2" onClick={() => onSheet({ mode: "recurring", item: r })}>
              {body}
            </button>
          ) : (
            <div key={r.id} className="flex items-center gap-3 px-4 py-3">
              {body}
            </div>
          );
        })}
      </Card>
      <p className="px-1 text-[12px] text-fg-subtle">Fällige Zahlungen werden nur gebucht, wenn du auf „buchen“ tippst. Doppelte Buchungen sind ausgeschlossen.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sparziele
// ---------------------------------------------------------------------------

function GoalList({ goals, today, canWrite, onSheet }: { goals: GoalView[]; today: string; canWrite: boolean; onSheet: (s: SheetState) => void }) {
  if (goals.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={PiggyBank}
          title="Noch keine Sparziele"
          description="Zum Beispiel Sommerurlaub, Notgroschen oder ein neues Fahrrad."
          action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "goal" })}>Sparziel anlegen</Button>}
        />
      </Card>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {goals.map((g) => {
        const pct = Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100));
        const done = g.savedAmount >= g.targetAmount;
        const monthsLeft = g.targetDate ? (Number(g.targetDate.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(g.targetDate.slice(5, 7)) - Number(today.slice(5, 7)) : null;
        const perMonth = monthsLeft && monthsLeft > 0 && !done ? (g.targetAmount - g.savedAmount) / monthsLeft : null;
        return (
          <Card key={g.id} className="grid gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-semibold">{g.name}</h3>
                <p className="text-[13px] text-fg-muted">
                  {g.targetDate ? `bis ${dayLabel(g.targetDate, { month: "long", year: "numeric" })}` : "ohne Termin"}
                  {perMonth !== null && ` · ${formatEuro(Math.ceil(perMonth))} pro Monat nötig`}
                </p>
              </div>
              {canWrite && (
                <Button size="sm" variant="ghost" onClick={() => onSheet({ mode: "goal", item: g })} aria-label={`${g.name} bearbeiten`}>
                  Bearbeiten
                </Button>
              )}
            </div>
            <div className="grid gap-1.5">
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${g.name}: ${pct} Prozent gespart`}>
                <div className="h-full rounded-full bg-accent-finance" style={{ width: `${pct}%` }} />
              </div>
              <p className="flex justify-between text-[13px] tabular-nums">
                <span>
                  <strong>{formatEuro(g.savedAmount)}</strong> <span className="text-fg-muted">von {formatEuro(g.targetAmount)}</span>
                </span>
                <span className={cn("font-medium", done ? "text-success" : "text-fg-muted")}>{done ? "Erreicht 🎉" : `${pct} %`}</span>
              </p>
            </div>
            {canWrite && (
              <Button size="sm" variant="outline" onClick={() => onSheet({ mode: "deposit", item: g })}>
                <Target className="size-4" aria-hidden /> Einzahlen / Entnehmen
              </Button>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function DepositForm({ goal, onDone }: { goal: GoalView; onDone: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const run = (sign: 1 | -1) => {
    const value = parseAmount(amount);
    if (value === null || value <= 0) return setError("Bitte einen gültigen Betrag eingeben.");
    start(async () => {
      const res = await depositGoal(goal.id, sign * value);
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else setError(res.error);
    });
  };
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(1);
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor="deposit-amount" className="text-sm font-medium">
          Betrag
        </label>
        <div className="relative">
          <Input id="deposit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" className="pr-8 tabular-nums" autoFocus />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden>
            €
          </span>
        </div>
        {error && (
          <p className="text-[13px] text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" disabled={pending || goal.savedAmount <= 0} onClick={() => run(-1)}>
          Entnehmen
        </Button>
        <Button type="submit" loading={pending}>
          Einzahlen
        </Button>
      </div>
    </form>
  );
}
