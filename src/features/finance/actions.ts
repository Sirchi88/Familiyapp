"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { formatEuro } from "@/lib/money";
import {
  budgetSchema,
  csvImportSchema,
  goalSchema,
  recurringSchema,
  shoppingExpenseSchema,
  transactionSchema,
  type BudgetInput,
  type CsvImportInput,
  type GoalInput,
  type RecurringInput,
  type TransactionInput,
} from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };

function revalidateFinance() {
  revalidatePath("/finanzen");
  revalidatePath("/");
}

async function requireFinanceWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.finance, "write") ? ctx : null;
}

/** Prüft, dass referenzierte Kategorien/Mitglieder zur Familie gehören (zusätzlich zum DB-Trigger). */
async function categoryBelongs(ctx: FamilyContext, categoryId: string | null) {
  if (!categoryId) return true;
  const supabase = await createClient();
  const { data } = await supabase.from("finance_categories").select("id").eq("id", categoryId).eq("family_id", ctx.family.id).maybeSingle();
  return Boolean(data);
}

const invalid = (issues: { path: PropertyKey[]; message: string }[]) => ({ fieldErrors: zodFieldErrors(issues), error: issues[0]?.message ?? "Bitte Eingaben prüfen." });

// ---------------------------------------------------------------------------
// Buchungen
// ---------------------------------------------------------------------------

export async function saveTransaction(input: TransactionInput): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  if (!(await categoryBelongs(ctx, v.categoryId))) return { error: "Unbekannte Kategorie." };
  if (v.memberId && !ctx.members.some((m) => m.id === v.memberId)) return { error: "Unbekanntes Familienmitglied." };
  const row = {
    date: v.date,
    kind: v.kind,
    amount: v.amount,
    category_id: v.categoryId,
    description: v.description,
    counterparty: v.counterparty,
    member_id: v.memberId,
    notes: v.notes,
  };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("transactions").update(row).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("transactions").insert({ ...row, family_id: ctx.family.id, source: "manual", created_by: ctx.userId });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: v.id ? "Buchung gespeichert" : `${v.kind === "income" ? "Einnahme" : "Ausgabe"} über ${formatEuro(v.amount)} erfasst` };
}

export async function deleteTransaction(id: string): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: "Buchung gelöscht" };
}

/** Prozess Einkauf → Finanzen: Betrag des Einkaufs als Lebensmittel-Ausgabe erfassen. */
export async function recordShoppingExpense(input: { amount: number; storeId: string | null }): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = shoppingExpenseSchema.safeParse({ ...input, date: formatPlainDate(todayIn(ctx.family.timezone)) });
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const supabase = await createClient();
  const [{ data: category }, store] = await Promise.all([
    supabase.from("finance_categories").select("id").eq("family_id", ctx.family.id).eq("key", "groceries").maybeSingle(),
    v.storeId ? supabase.from("stores").select("id, name").eq("id", v.storeId).eq("family_id", ctx.family.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (v.storeId && !store.data) return { error: "Unbekannter Markt." };
  const { error } = await supabase.from("transactions").insert({
    family_id: ctx.family.id,
    date: v.date,
    kind: "expense",
    amount: v.amount,
    category_id: category?.id ?? null,
    description: store.data ? `Einkauf ${store.data.name}` : "Einkauf",
    counterparty: store.data?.name ?? null,
    store_id: store.data?.id ?? null,
    member_id: ctx.member.id,
    source: "shopping",
    created_by: ctx.userId,
  });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: `${formatEuro(v.amount)} als Lebensmittel-Ausgabe erfasst` };
}

/**
 * Optionaler CSV-Import. Die Zeilen wurden vom Nutzer geprüft; bereits
 * importierte Zeilen (gleicher Hash) werden übersprungen.
 */
export async function importTransactions(input: CsvImportInput): Promise<ActionState & { imported?: number; duplicates?: number }> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = csvImportSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const rows = parsed.data;
  const supabase = await createClient();

  const categoryIds = [...new Set(rows.map((r) => r.categoryId).filter((c): c is string => Boolean(c)))];
  if (categoryIds.length) {
    const { data } = await supabase.from("finance_categories").select("id").eq("family_id", ctx.family.id).in("id", categoryIds);
    if ((data?.length ?? 0) !== categoryIds.length) return { error: "Unbekannte Kategorie im Import." };
  }

  const existing = new Set<string>();
  const hashes = [...new Set(rows.map((r) => r.hash))];
  for (let i = 0; i < hashes.length; i += 200) {
    const { data, error } = await supabase.from("transactions").select("import_hash").eq("family_id", ctx.family.id).in("import_hash", hashes.slice(i, i + 200));
    if (error) return { error: friendlyError(error.message) };
    for (const d of data) if (d.import_hash) existing.add(d.import_hash);
  }
  const seen = new Set<string>();
  const fresh = rows.filter((r) => !existing.has(r.hash) && !seen.has(r.hash) && seen.add(r.hash));
  if (fresh.length) {
    const { error } = await supabase.from("transactions").insert(
      fresh.map((r) => ({
        family_id: ctx.family.id,
        date: r.date,
        kind: r.kind,
        amount: r.amount,
        category_id: r.categoryId,
        description: r.description,
        counterparty: r.counterparty,
        source: "csv",
        import_hash: r.hash,
        created_by: ctx.userId,
      })),
    );
    if (error) return { error: error.code === "23505" ? "Ein Teil der Buchungen wurde gerade schon importiert. Bitte erneut versuchen." : friendlyError(error.message) };
  }
  revalidateFinance();
  const duplicates = rows.length - fresh.length;
  return {
    ok: true,
    imported: fresh.length,
    duplicates,
    message: `${fresh.length} ${fresh.length === 1 ? "Buchung" : "Buchungen"} importiert${duplicates ? `, ${duplicates} bereits vorhanden` : ""}`,
  };
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export async function saveBudget(input: BudgetInput): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  if (!(await categoryBelongs(ctx, v.categoryId))) return { error: "Unbekannte Kategorie." };
  const supabase = await createClient();
  const { error } =
    v.amount === null
      ? await supabase.from("budgets").delete().eq("family_id", ctx.family.id).eq("category_id", v.categoryId)
      : await supabase.from("budgets").upsert({ family_id: ctx.family.id, category_id: v.categoryId, amount: v.amount }, { onConflict: "family_id,category_id" });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: v.amount === null ? "Budget entfernt" : `Budget ${formatEuro(v.amount)} pro Monat gespeichert` };
}

// ---------------------------------------------------------------------------
// Fixkosten & Verträge
// ---------------------------------------------------------------------------

export async function saveRecurring(input: RecurringInput): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  if (v.noticeDays !== null && !v.contractEnd)
    return { fieldErrors: { contractEnd: "Für die Kündigungsfrist bitte das Vertragsende angeben." }, error: "Für die Kündigungsfrist bitte das Vertragsende angeben." };
  if (!(await categoryBelongs(ctx, v.categoryId))) return { error: "Unbekannte Kategorie." };
  const row = {
    name: v.name,
    provider: v.provider,
    kind: v.kind,
    amount: v.amount,
    category_id: v.categoryId,
    interval: v.interval,
    next_due: v.nextDue,
    contract_end: v.contractEnd,
    notice_days: v.noticeDays,
    active: v.active,
    notes: v.notes,
  };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("recurring_payments").update(row).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("recurring_payments").insert({ ...row, family_id: ctx.family.id });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: v.id ? "Gespeichert" : `${v.name} angelegt` };
}

export async function deleteRecurring(id: string): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("recurring_payments").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: "Entfernt – bereits gebuchte Zahlungen bleiben erhalten" };
}

/** Bucht alle bis heute fälligen Fixkosten (nur auf ausdrücklichen Klick). */
export async function bookDueRecurring(): Promise<ActionState & { count?: number }> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_recurring", { p_family_id: ctx.family.id, p_until: formatPlainDate(todayIn(ctx.family.timezone)) });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  const n = data ?? 0;
  return { ok: true, count: n, message: n === 0 ? "Nichts Neues zu buchen" : `${n} ${n === 1 ? "Zahlung" : "Zahlungen"} gebucht` };
}

// ---------------------------------------------------------------------------
// Sparziele
// ---------------------------------------------------------------------------

export async function saveGoal(input: GoalInput): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const row = { name: v.name, target_amount: v.targetAmount, saved_amount: v.savedAmount, target_date: v.targetDate };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("savings_goals").update(row).eq("id", v.id).eq("family_id", ctx.family.id)
    : await supabase.from("savings_goals").insert({ ...row, family_id: ctx.family.id });
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: v.id ? "Sparziel gespeichert" : `Sparziel „${v.name}“ angelegt` };
}

export async function depositGoal(id: string, delta: number): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 9_999_999) return { error: "Ungültiger Betrag." };
  const supabase = await createClient();
  const { data: goal } = await supabase.from("savings_goals").select("saved_amount").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!goal) return { error: "Sparziel nicht gefunden." };
  const saved = Math.max(0, Math.round((Number(goal.saved_amount) + delta) * 100) / 100);
  const { error } = await supabase.from("savings_goals").update({ saved_amount: saved }).eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: `${delta > 0 ? "Eingezahlt" : "Entnommen"}: ${formatEuro(Math.abs(delta))}` };
}

export async function deleteGoal(id: string): Promise<ActionState> {
  const ctx = await requireFinanceWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("savings_goals").delete().eq("id", id).eq("family_id", ctx.family.id);
  if (error) return { error: friendlyError(error.message) };
  revalidateFinance();
  return { ok: true, message: "Sparziel gelöscht" };
}
