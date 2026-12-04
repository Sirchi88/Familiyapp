"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { parseAmount } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteGoal, deleteRecurring, deleteTransaction, saveBudget, saveGoal, saveRecurring, saveTransaction } from "./actions";
import { INTERVAL_LABELS } from "./contracts";
import type { CategoryView, GoalView, RecurringView, TransactionView } from "./data";
import { PAYMENT_INTERVALS, type MoneyKind } from "./schemas";

const amountStr = (n: number | null | undefined) => (n === null || n === undefined ? "" : n.toFixed(2).replace(".", ","));

/** Betragsfeld mit deutscher Schreibweise („12,50“). */
function AmountInput({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Input id={id} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" className="pr-8 tabular-nums" autoFocus={autoFocus} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden>
        €
      </span>
    </div>
  );
}

function KindToggle({ value, onChange }: { value: MoneyKind; onChange: (k: MoneyKind) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Art">
      {(["expense", "income"] as const).map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={cn("h-9 rounded-md text-sm font-medium text-fg-muted", value === k && "bg-surface text-fg shadow-card")}>
          {k === "expense" ? "Ausgabe" : "Einnahme"}
        </button>
      ))}
    </div>
  );
}

function CategorySelect({ id, kind, categories, value, onChange }: { id: string; kind: MoneyKind; categories: CategoryView[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Ohne Kategorie</option>
      {categories
        .filter((c) => c.kind === kind)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
    </Select>
  );
}

function DeleteButton({ label, onConfirm, pending }: { label: string; onConfirm: () => void; pending: boolean }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <Button type="button" variant="danger" loading={pending} onClick={onConfirm}>
      Wirklich löschen?
    </Button>
  ) : (
    <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
      <Trash2 className="size-4" aria-hidden /> {label}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Buchung
// ---------------------------------------------------------------------------

export function TransactionForm({ item, categories, today, onDone }: { item?: TransactionView; categories: CategoryView[]; today: string; onDone: () => void }) {
  const toast = useToast();
  const { members, me } = useFamily();
  const [kind, setKind] = useState<MoneyKind>(item?.kind ?? "expense");
  const [amount, setAmount] = useState(amountStr(item?.amount));
  const [date, setDate] = useState(item?.date ?? today);
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [counterparty, setCounterparty] = useState(item?.counterparty ?? "");
  const [memberId, setMemberId] = useState(item ? (item.memberId ?? "") : me.id);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    if (value === null || value <= 0) return setErrors({ amount: "Bitte einen gültigen Betrag eingeben, z. B. 12,50." });
    start(async () => {
      const res = await saveTransaction({ id: item?.id, kind, amount: value, date, categoryId: categoryId || null, description, counterparty, memberId: memberId || null, notes });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <KindToggle
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (categories.find((c) => c.id === categoryId)?.kind !== k) setCategoryId("");
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag" htmlFor="tx-amount" error={errors.amount}>
          <AmountInput id="tx-amount" value={amount} onChange={setAmount} autoFocus={!item} />
        </Field>
        <Field label="Datum" htmlFor="tx-date" error={errors.date}>
          <Input id="tx-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Beschreibung" htmlFor="tx-desc" error={errors.description}>
        <Input id="tx-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === "expense" ? "z. B. Wocheneinkauf, Schuhe Lena" : "z. B. Gehalt, Kindergeld"} />
      </Field>
      <Field label="Kategorie" htmlFor="tx-cat">
        <CategorySelect id="tx-cat" kind={kind} categories={categories} value={categoryId} onChange={setCategoryId} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === "expense" ? "Empfänger" : "Von"} htmlFor="tx-cp">
          <Input id="tx-cp" value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Wer" htmlFor="tx-member">
          <Select id="tx-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Familie</option>
            {members
              .filter((m) => m.isActive)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Notiz" htmlFor="tx-notes">
        <Textarea id="tx-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {item ? (
          <DeleteButton
            label="Löschen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deleteTransaction(item.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gelöscht");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {item ? "Speichern" : "Erfassen"}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

export function BudgetForm({ categories, budgets, initialCategoryId, onDone }: { categories: CategoryView[]; budgets: { categoryId: string; amount: number }[]; initialCategoryId?: string; onDone: () => void }) {
  const toast = useToast();
  const expense = categories.filter((c) => c.kind === "expense");
  const fallback = initialCategoryId ?? expense.find((c) => c.key === "groceries")?.id ?? expense[0]?.id ?? "";
  const [categoryId, setCategoryId] = useState(fallback);
  const existing = budgets.find((b) => b.categoryId === categoryId);
  const [amount, setAmount] = useState(amountStr(budgets.find((b) => b.categoryId === fallback)?.amount));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const run = (value: number | null) =>
    start(async () => {
      const res = await saveBudget({ categoryId, amount: value });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else setError(res.error);
    });

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const value = parseAmount(amount);
        if (value === null || value <= 0) return setError("Bitte einen gültigen Betrag eingeben, z. B. 600.");
        run(value);
      }}
    >
      <Field label="Kategorie" htmlFor="budget-cat">
        <Select
          id="budget-cat"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setAmount(amountStr(budgets.find((b) => b.categoryId === e.target.value)?.amount));
          }}
        >
          {expense.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Budget pro Monat" htmlFor="budget-amount" error={error}>
        <AmountInput id="budget-amount" value={amount} onChange={setAmount} autoFocus />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {existing ? (
          <Button type="button" variant="ghost" className="text-danger" onClick={() => run(null)} disabled={pending}>
            <Trash2 className="size-4" aria-hidden /> Budget entfernen
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          Speichern
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Fixkosten & Verträge
// ---------------------------------------------------------------------------

export function RecurringForm({ item, categories, today, onDone }: { item?: RecurringView; categories: CategoryView[]; today: string; onDone: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<MoneyKind>(item?.kind ?? "expense");
  const [name, setName] = useState(item?.name ?? "");
  const [provider, setProvider] = useState(item?.provider ?? "");
  const [amount, setAmount] = useState(amountStr(item?.amount));
  const [interval, setPayInterval] = useState(item?.interval ?? "monthly");
  const [nextDue, setNextDue] = useState(item?.nextDue ?? today);
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [contractEnd, setContractEnd] = useState(item?.contractEnd ?? "");
  const [noticeDays, setNoticeDays] = useState(item?.noticeDays?.toString() ?? "");
  const [active, setActive] = useState(item?.active ?? true);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    if (value === null || value <= 0) return setErrors({ amount: "Bitte einen gültigen Betrag eingeben." });
    start(async () => {
      const res = await saveRecurring({
        id: item?.id,
        kind,
        name,
        provider,
        amount: value,
        interval,
        nextDue,
        categoryId: categoryId || null,
        contractEnd: contractEnd || null,
        noticeDays: noticeDays ? Number(noticeDays) : null,
        active,
        notes,
      });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <KindToggle value={kind} onChange={setKind} />
      <Field label="Name" htmlFor="rec-name" error={errors.name}>
        <Input id="rec-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "expense" ? "z. B. Miete, Strom, Handyvertrag" : "z. B. Gehalt, Kindergeld"} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag" htmlFor="rec-amount" error={errors.amount}>
          <AmountInput id="rec-amount" value={amount} onChange={setAmount} />
        </Field>
        <Field label="Rhythmus" htmlFor="rec-interval">
          <Select id="rec-interval" value={interval} onChange={(e) => setPayInterval(e.target.value as typeof interval)}>
            {PAYMENT_INTERVALS.map((i) => (
              <option key={i} value={i}>
                {INTERVAL_LABELS[i]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nächste Fälligkeit" htmlFor="rec-next" error={errors.nextDue}>
          <Input id="rec-next" type="date" value={nextDue} onChange={(e) => e.target.value && setNextDue(e.target.value)} />
        </Field>
        <Field label="Kategorie" htmlFor="rec-cat">
          <CategorySelect id="rec-cat" kind={kind} categories={categories} value={categoryId} onChange={setCategoryId} />
        </Field>
      </div>
      <Field label="Anbieter" htmlFor="rec-provider">
        <Input id="rec-provider" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="optional" />
      </Field>
      {kind === "expense" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Vertragsende" htmlFor="rec-end" error={errors.contractEnd} hint="optional">
            <Input id="rec-end" type="date" value={contractEnd} onChange={(e) => setContractEnd(e.target.value)} />
          </Field>
          <Field label="Kündigungsfrist" htmlFor="rec-notice" hint="Tage vor Vertragsende" error={errors.noticeDays}>
            <Input id="rec-notice" inputMode="numeric" value={noticeDays} onChange={(e) => setNoticeDays(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="z. B. 90" />
          </Field>
        </div>
      )}
      <Field label="Notiz" htmlFor="rec-notes">
        <Textarea id="rec-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
        <span>
          <span className="block text-[15px] font-medium">Aktiv</span>
          <span className="block text-[13px] text-fg-muted">Pausierte Zahlungen werden nicht gebucht.</span>
        </span>
        <Switch checked={active} onCheckedChange={setActive} aria-label="Aktiv" />
      </label>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {item ? (
          <DeleteButton
            label="Entfernen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deleteRecurring(item.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Entfernt");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {item ? "Speichern" : "Anlegen"}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sparziel
// ---------------------------------------------------------------------------

export function GoalForm({ item, onDone }: { item?: GoalView; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [target, setTarget] = useState(amountStr(item?.targetAmount));
  const [saved, setSaved] = useState(amountStr(item?.savedAmount ?? 0));
  const [targetDate, setTargetDate] = useState(item?.targetDate ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = parseAmount(target);
    const s = saved.trim() ? parseAmount(saved) : 0;
    if (t === null || t <= 0) return setErrors({ targetAmount: "Bitte ein gültiges Ziel eingeben." });
    if (s === null || s < 0) return setErrors({ savedAmount: "Bitte einen gültigen Betrag eingeben." });
    start(async () => {
      const res = await saveGoal({ id: item?.id, name, targetAmount: t, savedAmount: s, targetDate: targetDate || null });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label="Wofür?" htmlFor="goal-name" error={errors.name}>
        <Input id="goal-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Sommerurlaub, Notgroschen, Fahrrad" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ziel" htmlFor="goal-target" error={errors.targetAmount}>
          <AmountInput id="goal-target" value={target} onChange={setTarget} />
        </Field>
        <Field label="Schon gespart" htmlFor="goal-saved" error={errors.savedAmount}>
          <AmountInput id="goal-saved" value={saved} onChange={setSaved} />
        </Field>
      </div>
      <Field label="Bis wann?" htmlFor="goal-date" hint="optional">
        <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {item ? (
          <DeleteButton
            label="Löschen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deleteGoal(item.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gelöscht");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {item ? "Speichern" : "Sparziel anlegen"}
        </Button>
      </div>
    </form>
  );
}
