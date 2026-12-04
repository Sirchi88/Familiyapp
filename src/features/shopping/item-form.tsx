"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { CATEGORY_LABELS, PRODUCT_CATEGORIES, guessCategory, type ProductCategory } from "@/lib/product-categories";
import { UNIT_OPTIONS } from "@/lib/quantities";
import { deleteItem, saveItem } from "./actions";
import type { ShoppingItemView, StoreView } from "./data";

export function ItemForm({ item, stores, onDone }: { item?: ShoppingItemView; stores: StoreView[]; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity?.toString().replace(".", ",") ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [category, setCategory] = useState<ProductCategory>(item?.category ?? "other");
  const [touchedCategory, setTouchedCategory] = useState(Boolean(item));
  const [storeId, setStoreId] = useState(item?.storeId ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const shownCategory = touchedCategory ? category : guessCategory(name);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quantity.trim() ? Number(quantity.replace(",", ".")) : null;
    if (q !== null && !(q > 0)) return setErrors({ quantity: "Bitte eine Zahl größer 0 eingeben." });
    start(async () => {
      const res = await saveItem({ id: item?.id, name, quantity: q, unit: unit || null, category: shownCategory, storeId: storeId || null, note });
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
      <Field label="Artikel" htmlFor="item-name" error={errors.name}>
        <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!item} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Menge" htmlFor="item-qty" error={errors.quantity}>
          <Input id="item-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Einheit" htmlFor="item-unit">
          <Select id="item-unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">–</option>
            {[...new Set([...(unit ? [unit] : []), ...UNIT_OPTIONS])].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Warengruppe" htmlFor="item-cat" hint="Wird für diesen Artikel gemerkt.">
        <Select
          id="item-cat"
          value={shownCategory}
          onChange={(e) => {
            setTouchedCategory(true);
            setCategory(e.target.value as ProductCategory);
          }}
        >
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Markt" htmlFor="item-store" hint="„Überall“ erscheint bei jedem Markt.">
        <Select id="item-store" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
          <option value="">Überall</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              Nur bei {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notiz" htmlFor="item-note">
        <Input id="item-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Bio, die große Packung" />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {item ? (
          <Button
            type="button"
            variant="ghost"
            className="text-danger"
            onClick={() =>
              start(async () => {
                const res = await deleteItem(item.id);
                if (res.error) toast(res.error, "error");
                else onDone();
              })
            }
          >
            <Trash2 className="size-4" aria-hidden /> Entfernen
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {item ? "Speichern" : "Hinzufügen"}
        </Button>
      </div>
    </form>
  );
}
