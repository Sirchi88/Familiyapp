import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import { sumAmounts } from "@/lib/money";
import { monthRange, shiftMonth, type PaymentInterval } from "./contracts";
import type { MoneyKind } from "./schemas";

export interface CategoryView {
  id: string;
  key: string | null;
  name: string;
  kind: MoneyKind;
  color: string;
}

export interface TransactionView {
  id: string;
  date: string;
  kind: MoneyKind;
  amount: number;
  categoryId: string | null;
  description: string;
  counterparty: string | null;
  memberId: string | null;
  source: string;
  notes: string | null;
}

export interface RecurringView {
  id: string;
  name: string;
  provider: string | null;
  kind: MoneyKind;
  amount: number;
  categoryId: string | null;
  interval: PaymentInterval;
  nextDue: string;
  contractEnd: string | null;
  noticeDays: number | null;
  active: boolean;
  notes: string | null;
}

export interface BudgetView {
  categoryId: string;
  amount: number;
}

export interface GoalView {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string | null;
}

export interface MonthTotals {
  month: string;
  income: number;
  expense: number;
}

export async function loadCategories(ctx: FamilyContext): Promise<CategoryView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("finance_categories").select("id, key, name, kind, color").eq("family_id", ctx.family.id).order("sort").order("name");
  if (error) throw error;
  return data;
}

export async function loadTransactions(ctx: FamilyContext, month: string): Promise<TransactionView[]> {
  const { from, to } = monthRange(month);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("id, date, kind, amount, category_id, description, counterparty, member_id, source, notes")
    .eq("family_id", ctx.family.id)
    .gte("date", from)
    .lte("date", to)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return data.map((t) => ({
    id: t.id,
    date: t.date,
    kind: t.kind,
    amount: Number(t.amount),
    categoryId: t.category_id,
    description: t.description,
    counterparty: t.counterparty,
    memberId: t.member_id,
    source: t.source,
    notes: t.notes,
  }));
}

/** Summen je Monat für die letzten `months` Monate bis einschließlich `month`. */
export async function loadTrend(ctx: FamilyContext, month: string, months = 6): Promise<MonthTotals[]> {
  const first = shiftMonth(month, -(months - 1));
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("date, kind, amount")
    .eq("family_id", ctx.family.id)
    .gte("date", monthRange(first).from)
    .lte("date", monthRange(month).to)
    .limit(20000);
  if (error) throw error;
  const buckets = new Map<string, { income: number[]; expense: number[] }>();
  for (let i = 0; i < months; i++) buckets.set(shiftMonth(first, i), { income: [], expense: [] });
  for (const t of data) buckets.get(t.date.slice(0, 7))?.[t.kind].push(Number(t.amount));
  return [...buckets].map(([m, b]) => ({ month: m, income: sumAmounts(b.income), expense: sumAmounts(b.expense) }));
}

export async function loadRecurring(ctx: FamilyContext): Promise<RecurringView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_payments")
    .select("id, name, provider, kind, amount, category_id, interval, next_due, contract_end, notice_days, active, notes")
    .eq("family_id", ctx.family.id)
    .order("next_due");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    provider: r.provider,
    kind: r.kind,
    amount: Number(r.amount),
    categoryId: r.category_id,
    interval: r.interval,
    nextDue: r.next_due,
    contractEnd: r.contract_end,
    noticeDays: r.notice_days,
    active: r.active,
    notes: r.notes,
  }));
}

export async function loadBudgets(ctx: FamilyContext): Promise<BudgetView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("budgets").select("category_id, amount").eq("family_id", ctx.family.id);
  if (error) throw error;
  return data.map((b) => ({ categoryId: b.category_id, amount: Number(b.amount) }));
}

export async function loadGoals(ctx: FamilyContext): Promise<GoalView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("savings_goals").select("id, name, target_amount, saved_amount, target_date").eq("family_id", ctx.family.id).order("created_at");
  if (error) throw error;
  return data.map((g) => ({ id: g.id, name: g.name, targetAmount: Number(g.target_amount), savedAmount: Number(g.saved_amount), targetDate: g.target_date }));
}

/** Für die Dashboard-Kachel: Lebensmittel-Budget (oder erstes Budget) im laufenden Monat. */
export async function loadBudgetSummary(ctx: FamilyContext, month: string) {
  const [categories, budgets, transactions] = await Promise.all([loadCategories(ctx), loadBudgets(ctx), loadTransactions(ctx, month)]);
  const expense = sumAmounts(transactions.filter((t) => t.kind === "expense").map((t) => t.amount));
  const income = sumAmounts(transactions.filter((t) => t.kind === "income").map((t) => t.amount));
  const groceries = categories.find((c) => c.key === "groceries");
  const budget = budgets.find((b) => b.categoryId === groceries?.id) ?? budgets[0] ?? null;
  const category = budget ? categories.find((c) => c.id === budget.categoryId) ?? null : null;
  const spent = budget ? sumAmounts(transactions.filter((t) => t.kind === "expense" && t.categoryId === budget.categoryId).map((t) => t.amount)) : 0;
  return { month, expense, income, budget: budget && category ? { name: category.name, amount: budget.amount, spent } : null };
}
