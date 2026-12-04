import type { Metadata } from "next";
import { FinancePage, type FinanceTab } from "@/features/finance/finance-page";
import { loadBudgets, loadCategories, loadGoals, loadRecurring, loadTransactions, loadTrend } from "@/features/finance/data";
import { requireModuleAccess } from "@/lib/family/context";
import { formatPlainDate, todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Finanzen" };

const TABS: FinanceTab[] = ["uebersicht", "buchungen", "fixkosten", "sparziele"];

export default async function FinanzenPage({ searchParams }: PageProps<"/finanzen">) {
  const ctx = await requireModuleAccess("finance", "read");
  const sp = await searchParams;
  const today = formatPlainDate(todayIn(ctx.family.timezone));
  const tab = TABS.find((t) => t === sp.tab) ?? "uebersicht";
  const month = typeof sp.monat === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.monat) ? sp.monat : today.slice(0, 7);
  const [categories, transactions, trend, recurring, budgets, goals] = await Promise.all([
    loadCategories(ctx),
    loadTransactions(ctx, month),
    loadTrend(ctx, month),
    loadRecurring(ctx),
    loadBudgets(ctx),
    loadGoals(ctx),
  ]);
  return (
    <FinancePage tab={tab} month={month} today={today} categories={categories} transactions={transactions} trend={trend} recurring={recurring} budgets={budgets} goals={goals} />
  );
}
