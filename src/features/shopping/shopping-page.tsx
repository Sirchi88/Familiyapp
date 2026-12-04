"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, Archive, Check, Minus, PackageCheck, Plus, ShoppingBasket, SlidersHorizontal, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { FilterChips, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { CATEGORY_EMOJI, CATEGORY_LABELS, PRODUCT_CATEGORIES } from "@/lib/product-categories";
import { formatQuantity } from "@/lib/quantities";
import { cn } from "@/lib/utils";
import { dayLabel } from "@/features/calendar/view-utils";
import { adjustPantry, finishShopping, quickAddItem, restockLowPantry, toggleItem } from "./actions";
import { recordShoppingExpense } from "@/features/finance/actions";
import { parseAmount } from "@/lib/money";
import type { PantryItemView, ProductSuggestion, ShoppingItemView, StoreView } from "./data";
import { ItemForm } from "./item-form";
import { PantryForm } from "./pantry-form";
import { expiryStatus, isLow, stepFor } from "./pantry-status";
import { LOCATION_LABELS, PANTRY_LOCATIONS, type PantryLocation } from "./schemas";
import { StoreManager } from "./store-manager";

type Tab = "liste" | "vorrat";
type SheetState =
  | { mode: "item"; item?: ShoppingItemView }
  | { mode: "stores" }
  | { mode: "finish" }
  | { mode: "pantry"; item?: PantryItemView }
  | null;

interface Props {
  tab: Tab;
  today: string;
  items: ShoppingItemView[];
  stores: StoreView[];
  pantry: PantryItemView[];
  suggestions: ProductSuggestion[];
}

export function ShoppingPage({ tab, today, items, stores, pantry, suggestions }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { permissions } = useFamily();
  const canWrite = hasAccess(permissions.shopping, "write");
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = () => {
    setSheet(null);
    router.refresh();
  };

  // Gemeinsame Liste aktuell halten (zweite Person im Laden)
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  const open = items.filter((i) => !i.checked).length;
  const lowCount = pantry.filter(isLow).length;

  return (
    <div>
      <PageHeader
        title="Einkauf"
        description={tab === "liste" ? (open === 0 ? "Die Liste ist leer" : `${open} ${open === 1 ? "Artikel" : "Artikel"} offen`) : `${pantry.length} Vorräte`}
        actions={
          canWrite &&
          (tab === "liste" ? (
            <Button variant="outline" size="sm" onClick={() => setSheet({ mode: "stores" })}>
              <Store className="size-4" aria-hidden /> Märkte
            </Button>
          ) : (
            <Button size="sm" onClick={() => setSheet({ mode: "pantry" })}>
              <Plus className="size-4" aria-hidden /> Vorrat
            </Button>
          ))
        }
      />
      <SegmentedTabs
        value={tab}
        onChange={(t) => router.push(`${pathname}?tab=${t}`, { scroll: false })}
        tabs={[
          { value: "liste", label: "Einkaufsliste", count: open },
          { value: "vorrat", label: "Vorrat", count: lowCount },
        ]}
      />

      {tab === "liste" ? (
        <ShoppingList items={items} stores={stores} pantry={pantry} suggestions={suggestions} canWrite={canWrite} onEdit={(item) => setSheet({ mode: "item", item })} onFinish={() => setSheet({ mode: "finish" })} />
      ) : (
        <PantryList pantry={pantry} today={today} canWrite={canWrite} onEdit={(item) => setSheet({ mode: "pantry", item })} />
      )}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "item" && (
          <SheetContent title={sheet.item ? "Artikel bearbeiten" : "Artikel hinzufügen"}>
            <ItemForm item={sheet.item} stores={stores} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "stores" && (
          <SheetContent title="Märkte" description="Ordne Artikel einem Markt zu, wenn es sie nur dort gibt. Alles andere erscheint bei jedem Markt.">
            <StoreManager stores={stores} onChanged={() => router.refresh()} />
          </SheetContent>
        )}
        {sheet?.mode === "finish" && (
          <SheetContent title="Einkauf abschließen">
            <FinishShopping count={items.filter((i) => i.checked).length} stores={stores} canRecordExpense={hasAccess(permissions.finance, "write")} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "pantry" && (
          <SheetContent title={sheet.item ? "Vorrat bearbeiten" : "Vorrat hinzufügen"}>
            <PantryForm item={sheet.item} onDone={close} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Einkaufsliste
// ---------------------------------------------------------------------------

function ShoppingList({
  items,
  stores,
  pantry,
  suggestions,
  canWrite,
  onEdit,
  onFinish,
}: {
  items: ShoppingItemView[];
  stores: StoreView[];
  pantry: PantryItemView[];
  suggestions: ProductSuggestion[];
  canWrite: boolean;
  onEdit: (item: ShoppingItemView) => void;
  onFinish: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const [store, setStore] = useState<string>("all");
  const [text, setText] = useState("");
  const [adding, startAdd] = useTransition();
  const [, startToggle] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (state, { id, checked }: { id: string; checked: boolean }) =>
    state.map((i) => (i.id === id ? { ...i, checked } : i)),
  );
  const storeById = new Map(stores.map((s) => [s.id, s]));
  const visible = optimistic.filter((i) => store === "all" || i.storeId === null || i.storeId === store);
  const openItems = visible.filter((i) => !i.checked);
  const checked = visible.filter((i) => i.checked);
  const onList = new Set(items.filter((i) => !i.checked).map((i) => i.name.toLowerCase()));
  const low = pantry.filter((p) => isLow(p) && !onList.has(p.name.toLowerCase()));

  const toggle = (item: ShoppingItemView) =>
    startToggle(async () => {
      setOptimistic({ id: item.id, checked: !item.checked });
      const res = await toggleItem(item.id, !item.checked);
      if (res.error) toast(res.error, "error");
      router.refresh();
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const submitted = text;
    if (!submitted.trim()) return;
    // Sofort leeren, damit der nächste Artikel direkt getippt werden kann
    setText("");
    startAdd(async () => {
      const res = await quickAddItem(submitted, null);
      if (res.error) {
        toast(res.error, "error");
        setText((current) => current || submitted);
      } else {
        toast(res.message ?? "Hinzugefügt");
        router.refresh();
      }
    });
  };

  return (
    <>
      {stores.length > 0 && (
        <FilterChips
          label="Nach Markt filtern"
          value={store}
          onChange={setStore}
          options={[{ value: "all", label: "Alle Märkte" }, ...stores.map((s) => ({ value: s.id, label: s.name, color: s.color }))]}
        />
      )}

      {canWrite && (
        <form onSubmit={add} className="mb-4 flex gap-2">
          <Input
            aria-label="Artikel hinzufügen"
            placeholder="z. B. 2 kg Kartoffeln"
            value={text}
            onChange={(e) => setText(e.target.value)}
            list="product-suggestions"
            autoComplete="off"
            enterKeyHint="done"
          />
          <datalist id="product-suggestions">
            {suggestions.map((s) => (
              <option key={s.name} value={s.name} />
            ))}
          </datalist>
          <Button type="submit" loading={adding} aria-label="Hinzufügen" className="shrink-0">
            <Plus className="size-4" aria-hidden />
          </Button>
        </form>
      )}

      {canWrite && low.length > 0 && <LowStockBanner low={low} />}

      {openItems.length === 0 && checked.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShoppingBasket}
            title={items.length === 0 ? "Die Einkaufsliste ist leer" : "Für diesen Markt ist nichts offen"}
            description={canWrite ? "Tippe oben einen Artikel ein oder übernimm die Zutaten aus dem Essensplan." : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {PRODUCT_CATEGORIES.map((cat) => {
            const list = openItems.filter((i) => i.category === cat);
            if (list.length === 0) return null;
            return (
              <section key={cat}>
                <h2 className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-wide text-fg-subtle">
                  <span aria-hidden>{CATEGORY_EMOJI[cat]}</span> {CATEGORY_LABELS[cat]}
                </h2>
                <Card className="p-1.5">
                  {list.map((i) => (
                    <ItemRow key={i.id} item={i} store={i.storeId ? storeById.get(i.storeId) : undefined} showStore={store === "all"} canWrite={canWrite} onToggle={() => toggle(i)} onEdit={() => onEdit(i)} />
                  ))}
                </Card>
              </section>
            );
          })}

          {checked.length > 0 && (
            <section>
              <div className="mb-1.5 flex items-center justify-between px-1">
                <h2 className="text-[13px] font-semibold uppercase tracking-wide text-fg-subtle">Im Wagen · {checked.length}</h2>
                {canWrite && (
                  <Button size="sm" onClick={onFinish}>
                    <PackageCheck className="size-4" aria-hidden /> Einkauf abschließen
                  </Button>
                )}
              </div>
              <Card className="p-1.5 opacity-80">
                {checked.map((i) => (
                  <ItemRow key={i.id} item={i} store={i.storeId ? storeById.get(i.storeId) : undefined} showStore={store === "all"} canWrite={canWrite} onToggle={() => toggle(i)} onEdit={() => onEdit(i)} />
                ))}
              </Card>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function ItemRow({
  item,
  store,
  showStore,
  canWrite,
  onToggle,
  onEdit,
}: {
  item: ShoppingItemView;
  store?: StoreView;
  showStore: boolean;
  canWrite: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const qty = formatQuantity(item.quantity, item.unit);
  return (
    <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        aria-label={`${item.name} ${item.checked ? "zurücklegen" : "abhaken"}`}
        disabled={!canWrite}
        onClick={onToggle}
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
          item.checked ? "border-accent-shopping bg-accent-shopping text-white" : "border-border-strong hover:border-accent-shopping",
        )}
      >
        {item.checked && <Check className="size-4" aria-hidden />}
      </button>
      <button type="button" className="min-w-0 flex-1 py-1 text-left" onClick={canWrite ? onEdit : undefined} disabled={!canWrite}>
        <p className={cn("truncate text-[16px]", item.checked && "text-fg-subtle line-through")}>
          {qty && <span className="font-semibold tabular-nums">{qty} </span>}
          {item.name}
        </p>
        {(item.note || (showStore && store)) && (
          <p className="flex items-center gap-2 truncate text-[13px] text-fg-muted">
            {showStore && store && (
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full" style={{ backgroundColor: store.color }} /> nur {store.name}
              </span>
            )}
            {item.note}
          </p>
        )}
      </button>
    </div>
  );
}

function LowStockBanner({ low }: { low: PantryItemView[] }) {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="mb-4 flex items-center gap-3 rounded-lg bg-accent-shopping/12 px-3 py-2.5 text-sm">
      <AlertTriangle className="size-4 shrink-0 text-accent-shopping" aria-hidden />
      <p className="flex-1">
        <strong>{low.length} Vorräte sind knapp:</strong> {low.slice(0, 4).map((p) => p.name).join(", ")}
        {low.length > 4 && " …"}
      </p>
      <Button
        size="sm"
        variant="outline"
        loading={pending}
        onClick={() =>
          start(async () => {
            const res = await restockLowPantry(low.map((p) => p.id));
            if (res.error) toast(res.error, "error");
            else {
              toast(res.message ?? "Hinzugefügt");
              router.refresh();
            }
          })
        }
      >
        Auf die Liste
      </Button>
    </div>
  );
}

function FinishShopping({ count, stores, canRecordExpense, onDone }: { count: number; stores: StoreView[]; canRecordExpense: boolean; onDone: () => void }) {
  const toast = useToast();
  const [toPantry, setToPantry] = useState(true);
  const [amount, setAmount] = useState("");
  const [storeId, setStoreId] = useState("");
  const [amountError, setAmountError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4">
      <p className="text-[15px] text-fg-muted">
        {count} abgehakte {count === 1 ? "Artikel wird" : "Artikel werden"} von der Liste entfernt.
      </p>
      <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
        <span>
          <span className="block text-[15px] font-medium">In den Vorrat übernehmen</span>
          <span className="block text-[13px] text-fg-muted">Mengen werden zu vorhandenen Vorräten addiert. Drogerie-/Haushaltsartikel nur mit Mengenangabe.</span>
        </span>
        <Switch checked={toPantry} onCheckedChange={setToPantry} aria-label="In den Vorrat übernehmen" />
      </label>
      {canRecordExpense && (
        <div className="grid gap-2 rounded-lg bg-surface-2 px-4 py-3">
          <label htmlFor="finish-amount" className="text-[15px] font-medium">
            Betrag im Haushaltsbuch erfassen <span className="font-normal text-fg-muted">(optional)</span>
          </label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <div className="relative">
              <Input
                id="finish-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value.replace(/[^\d.,]/g, ""));
                  setAmountError(undefined);
                }}
                placeholder="Bon-Summe, z. B. 54,30"
                className="bg-surface pr-8 tabular-nums"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden>
                €
              </span>
            </div>
            {stores.length > 0 && (
              <select aria-label="Markt" value={storeId} onChange={(e) => setStoreId(e.target.value)} className="h-11 rounded-md border border-border bg-surface px-2 text-[15px]">
                <option value="">Markt</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {amountError ? (
            <p className="text-[13px] text-danger" role="alert">
              {amountError}
            </p>
          ) : (
            <p className="text-[13px] text-fg-muted">Wird als Ausgabe „Lebensmittel“ gebucht und zählt fürs Monatsbudget.</p>
          )}
        </div>
      )}
      <Button
        loading={pending}
        onClick={() => {
          const value = amount.trim() ? parseAmount(amount) : null;
          if (amount.trim() && (value === null || value <= 0)) return setAmountError("Bitte einen gültigen Betrag eingeben.");
          start(async () => {
            const res = await finishShopping(toPantry);
            if (res.error) return toast(res.error, "error");
            if (value !== null) {
              const exp = await recordShoppingExpense({ amount: value, storeId: storeId || null });
              if (exp.error) toast(`Einkauf abgeschlossen, Betrag aber nicht erfasst: ${exp.error}`, "error");
              else toast(`${res.message ?? "Erledigt"} · ${exp.message}`);
            } else toast(res.message ?? "Erledigt");
            onDone();
          });
        }}
      >
        Abschließen
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vorrat
// ---------------------------------------------------------------------------

function PantryList({ pantry, today, canWrite, onEdit }: { pantry: PantryItemView[]; today: string; canWrite: boolean; onEdit: (item: PantryItemView) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [location, setLocation] = useState<PantryLocation | "all" | "attention">("all");
  const [, start] = useTransition();
  const attention = pantry.filter((p) => isLow(p) || expiryStatus(p.bestBefore, today));
  const list = location === "all" ? pantry : location === "attention" ? attention : pantry.filter((p) => p.location === location);
  const used = PANTRY_LOCATIONS.filter((l) => pantry.some((p) => p.location === l));

  const adjust = (p: PantryItemView, delta: number) =>
    start(async () => {
      const res = await adjustPantry(p.id, delta);
      if (res.error) toast(res.error, "error");
      router.refresh();
    });

  if (pantry.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Archive}
          title="Noch keine Vorräte erfasst"
          description="Beim Abschließen eines Einkaufs landen die Artikel automatisch hier. Du kannst Vorräte auch direkt eintragen."
        />
      </Card>
    );
  }

  return (
    <>
      <FilterChips
        label="Nach Lagerort filtern"
        value={location}
        onChange={setLocation}
        options={[
          { value: "all", label: "Alle" },
          ...(attention.length ? [{ value: "attention" as const, label: `Prüfen (${attention.length})` }] : []),
          ...used.map((l) => ({ value: l, label: LOCATION_LABELS[l] })),
        ]}
      />
      <Card className="p-1.5">
        {list.length === 0 ? (
          <EmptyState icon={SlidersHorizontal} title="Keine Einträge für diesen Filter" />
        ) : (
          list.map((p) => {
            const exp = expiryStatus(p.bestBefore, today);
            const low = isLow(p);
            return (
              <div key={p.id} className="flex items-center gap-3 rounded-lg px-2 py-2">
                <span className="text-lg" aria-hidden>
                  {CATEGORY_EMOJI[p.category]}
                </span>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={canWrite ? () => onEdit(p) : undefined} disabled={!canWrite}>
                  <p className="truncate text-[15px] font-medium">{p.name}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-fg-muted">
                    <span>{LOCATION_LABELS[p.location]}</span>
                    {exp && (
                      <Badge tone={exp === "expired" ? "danger" : "warning"}>
                        {exp === "expired" ? "abgelaufen" : "läuft ab"} {dayLabel(p.bestBefore!, { day: "numeric", month: "short" })}
                      </Badge>
                    )}
                    {!exp && p.bestBefore && <span>MHD {dayLabel(p.bestBefore, { day: "numeric", month: "short", year: "2-digit" })}</span>}
                    {low && <Badge tone="warning">knapp</Badge>}
                  </p>
                </button>
                <div className="flex items-center gap-1">
                  {canWrite && p.quantity !== null && (
                    <button type="button" aria-label={`${p.name} weniger`} className="inline-flex size-8 items-center justify-center rounded-full bg-surface-2" onClick={() => adjust(p, -stepFor(p.unit))}>
                      <Minus className="size-4" aria-hidden />
                    </button>
                  )}
                  <span className="min-w-14 text-center text-[14px] font-semibold tabular-nums">{p.quantity === null ? "vorhanden" : formatQuantity(p.quantity, p.unit) || "0"}</span>
                  {canWrite && p.quantity !== null && (
                    <button type="button" aria-label={`${p.name} mehr`} className="inline-flex size-8 items-center justify-center rounded-full bg-surface-2" onClick={() => adjust(p, stepFor(p.unit))}>
                      <Plus className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </Card>
    </>
  );
}
