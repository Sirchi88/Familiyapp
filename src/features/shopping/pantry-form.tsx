"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { CATEGORY_LABELS, PRODUCT_CATEGORIES, guessCategory, type ProductCategory } from "@/lib/product-categories";
import { UNIT_OPTIONS } from "@/lib/quantities";
import { deletePantryItem, savePantryItem } from "./actions";
import type { PantryItemView } from "./data";
import { LOCATION_LABELS, PANTRY_LOCATIONS, type PantryLocation } from "./schemas";

const num = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : null);
const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

export function PantryForm({ item, onDone }: { item?: PantryItemView; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<ProductCategory | null>(item?.category ?? null);
  const [location, setLocation] = useState<PantryLocation | null>(item?.location ?? null);
  const [quantity, setQuantity] = useState(str(item?.quantity));
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [minQuantity, setMinQuantity] = useState(str(item?.minQuantity));
  const [bestBefore, setBestBefore] = useState(item?.bestBefore ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);

  const shownCategory = category ?? guessCategory(name);
  const defaultLocation: PantryLocation = shownCategory === "frozen" ? "freezer" : shownCategory === "dairy" || shownCategory === "meat" ? "fridge" : "pantry";
  const shownLocation = location ?? defaultLocation;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = num(quantity);
    const m = num(minQuantity);
    const errs: Record<string, string> = {};
    if (q !== null && !(q >= 0)) errs.quantity = "Ungültige Menge.";
    if (m !== null && !(m >= 0)) errs.minQuantity = "Ungültige Menge.";
    if (Object.keys(errs).length) return setErrors(errs);
    start(async () => {
      const res = await savePantryItem({
        id: item?.id,
        name,
        category: shownCategory,
        location: shownLocation,
        quantity: q,
        unit: unit || null,
        minQuantity: m,
        bestBefore: bestBefore || null,
        notes,
      });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        if (!res.fieldErrors) toast(res.error ?? "Fehler", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label="Name" htmlFor="pantry-name" error={errors.name}>
        <Input id="pantry-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!item} placeholder="z. B. Spaghetti" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Menge" htmlFor="pantry-qty" error={errors.quantity}>
          <Input id="pantry-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Einheit" htmlFor="pantry-unit">
          <Select id="pantry-unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">–</option>
            {[...new Set([...(unit ? [unit] : []), ...UNIT_OPTIONS])].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lagerort" htmlFor="pantry-loc">
          <Select id="pantry-loc" value={shownLocation} onChange={(e) => setLocation(e.target.value as PantryLocation)}>
            {PANTRY_LOCATIONS.map((l) => (
              <option key={l} value={l}>
                {LOCATION_LABELS[l]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Mindesthaltbar bis" htmlFor="pantry-mhd">
          <Input id="pantry-mhd" type="date" value={bestBefore} onChange={(e) => setBestBefore(e.target.value)} />
        </Field>
      </div>
      <Field label="Nachkaufen ab" htmlFor="pantry-min" error={errors.minQuantity} hint="Bei dieser Menge oder weniger wird der Artikel als knapp markiert (gleiche Einheit).">
        <Input id="pantry-min" inputMode="decimal" value={minQuantity} onChange={(e) => setMinQuantity(e.target.value)} placeholder="optional" />
      </Field>
      <Field label="Warengruppe" htmlFor="pantry-cat">
        <Select id="pantry-cat" value={shownCategory} onChange={(e) => setCategory(e.target.value as ProductCategory)}>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notiz" htmlFor="pantry-notes">
        <Input id="pantry-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {item ? (
          confirm ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deletePantryItem(item.id);
                  if (res.error) toast(res.error, "error");
                  else onDone();
                })
              }
            >
              Wirklich entfernen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="size-4" aria-hidden /> Entfernen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {item ? "Speichern" : "Zum Vorrat hinzufügen"}
        </Button>
      </div>
    </form>
  );
}
