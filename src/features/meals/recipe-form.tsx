"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, ListPlus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { UNIT_OPTIONS, parseIngredient } from "@/lib/quantities";
import type { RecipeDraft } from "@/lib/recipe-import";
import { deleteRecipe, importRecipeFromUrl, saveRecipe } from "./actions";

export interface RecipeFormValues {
  id?: string;
  title: string;
  description: string;
  servings: number;
  prepMinutes: string;
  cookMinutes: string;
  tags: string;
  steps: string;
  ingredients: { key: string; name: string; quantity: string; unit: string; note: string }[];
  sourceUrl: string;
  imageUrl: string;
  notes: string;
}

let seq = 0;
const key = () => `i${++seq}`;
const qtyStr = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export function emptyRecipe(): RecipeFormValues {
  return { title: "", description: "", servings: 4, prepMinutes: "", cookMinutes: "", tags: "", steps: "", ingredients: [], sourceUrl: "", imageUrl: "", notes: "" };
}

export function fromDraft(d: RecipeDraft): RecipeFormValues {
  return {
    title: d.title,
    description: d.description,
    servings: d.servings,
    prepMinutes: d.prepMinutes ? String(d.prepMinutes) : "",
    cookMinutes: d.cookMinutes ? String(d.cookMinutes) : "",
    tags: d.tags.join(", "),
    steps: d.steps.join("\n\n"),
    ingredients: d.ingredients.map((i) => ({ key: key(), name: i.name, quantity: qtyStr(i.quantity), unit: i.unit ?? "", note: i.note ?? "" })),
    sourceUrl: d.sourceUrl,
    imageUrl: d.imageUrl ?? "",
    notes: "",
  };
}

export function RecipeForm({ initial, onSaved }: { initial: RecipeFormValues; onSaved: (id: string) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [url, setUrl] = useState("");
  const [paste, setPaste] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [importing, startImport] = useTransition();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof RecipeFormValues>(k: K, value: RecipeFormValues[K]) => setV((p) => ({ ...p, [k]: value }));
  const setIng = (k: string, patch: Partial<RecipeFormValues["ingredients"][number]>) =>
    setV((p) => ({ ...p, ingredients: p.ingredients.map((i) => (i.key === k ? { ...i, ...patch } : i)) }));

  const runImport = () =>
    startImport(async () => {
      const res = await importRecipeFromUrl(url);
      if (res.draft) {
        setV(fromDraft(res.draft));
        toast(res.message ?? "Rezept gelesen");
      } else toast(res.error ?? "Import fehlgeschlagen", "error");
    });

  const applyPaste = () => {
    const lines = (paste ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    setV((p) => ({
      ...p,
      ingredients: [
        ...p.ingredients,
        ...lines.map((l) => {
          const i = parseIngredient(l);
          return { key: key(), name: i.name, quantity: qtyStr(i.quantity), unit: i.unit ?? "", note: i.note ?? "" };
        }),
      ],
    }));
    setPaste(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const toNum = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : null);
    const bad = v.ingredients.find((i) => i.quantity.trim() && !(Number(i.quantity.replace(",", ".")) > 0));
    if (bad) return setErrors({ ingredients: `Ungültige Menge bei „${bad.name || "Zutat"}“.` });
    start(async () => {
      const res = await saveRecipe({
        id: v.id,
        title: v.title,
        description: v.description,
        servings: v.servings,
        prepMinutes: toNum(v.prepMinutes),
        cookMinutes: toNum(v.cookMinutes),
        tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
        steps: v.steps.split(/\n\s*\n|\n(?=\d+[.)]\s)/).map((s) => s.replace(/^\d+[.)]\s*/, "").trim()).filter(Boolean),
        ingredients: v.ingredients.filter((i) => i.name.trim()).map((i) => ({ name: i.name, quantity: toNum(i.quantity), unit: i.unit || null, note: i.note || null })),
        sourceUrl: v.sourceUrl || null,
        imageUrl: v.imageUrl || null,
        notes: v.notes,
      });
      if (res.ok && res.recipeId) {
        toast(res.message ?? "Gespeichert");
        onSaved(res.recipeId);
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      {!v.id && (
        <div className="rounded-lg bg-accent-meals/10 p-3">
          <label htmlFor="recipe-url" className="mb-1.5 block text-sm font-medium">
            Von einer Rezeptseite übernehmen
          </label>
          <div className="flex gap-2">
            <Input id="recipe-url" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.chefkoch.de/rezepte/…" />
            <Button type="button" variant="outline" loading={importing} disabled={!url.trim()} onClick={runImport}>
              <Download className="size-4" aria-hidden /> Lesen
            </Button>
          </div>
          <p className="mt-1.5 text-[12px] text-fg-muted">Funktioniert mit Seiten, die strukturierte Rezeptdaten anbieten (z. B. Chefkoch). Danach alles prüfen.</p>
        </div>
      )}

      <Field label="Titel" htmlFor="recipe-title" error={errors.title}>
        <Input id="recipe-title" value={v.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Portionen" htmlFor="recipe-servings" error={errors.servings}>
          <Input id="recipe-servings" type="number" min={1} max={50} value={v.servings} onChange={(e) => set("servings", Math.max(1, Math.min(50, Number(e.target.value) || 1)))} />
        </Field>
        <Field label="Vorbereitung" htmlFor="recipe-prep" hint="Minuten">
          <Input id="recipe-prep" inputMode="numeric" value={v.prepMinutes} onChange={(e) => set("prepMinutes", e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Kochen/Backen" htmlFor="recipe-cook" hint="Minuten">
          <Input id="recipe-cook" inputMode="numeric" value={v.cookMinutes} onChange={(e) => set("cookMinutes", e.target.value.replace(/\D/g, ""))} />
        </Field>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">Zutaten (für {v.servings} Portionen)</legend>
        {v.ingredients.map((i) => (
          <div key={i.key} className="grid grid-cols-[4.5rem_5.5rem_1fr_auto] gap-1.5">
            <Input aria-label="Menge" inputMode="decimal" value={i.quantity} onChange={(e) => setIng(i.key, { quantity: e.target.value })} className="px-2.5" />
            <Select aria-label="Einheit" value={i.unit} onChange={(e) => setIng(i.key, { unit: e.target.value })} className="px-2.5 pr-7">
              <option value="">–</option>
              {[...new Set([...(i.unit ? [i.unit] : []), ...UNIT_OPTIONS])].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
            <Input aria-label="Zutat" value={i.name} onChange={(e) => setIng(i.key, { name: e.target.value })} placeholder="Zutat" />
            <button type="button" aria-label={`${i.name || "Zutat"} entfernen`} className="inline-flex size-11 items-center justify-center rounded-md text-fg-muted hover:text-danger" onClick={() => set("ingredients", v.ingredients.filter((x) => x.key !== i.key))}>
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        {errors.ingredients && <p className="text-[13px] text-danger" role="alert">{errors.ingredients}</p>}
        {paste !== null ? (
          <div className="grid gap-2">
            <Textarea aria-label="Zutatenliste einfügen" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Eine Zutat pro Zeile, z. B.\n500 g Mehl\n3 Eier\n1 Prise Salz"} autoFocus />
            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={applyPaste}>Übernehmen</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPaste(null)}>Abbrechen</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => set("ingredients", [...v.ingredients, { key: key(), name: "", quantity: "", unit: "", note: "" }])}>
              <Plus className="size-4" aria-hidden /> Zutat
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPaste("")}>
              <ListPlus className="size-4" aria-hidden /> Liste einfügen
            </Button>
          </div>
        )}
      </fieldset>

      <Field label="Zubereitung" htmlFor="recipe-steps" hint="Schritte durch eine Leerzeile trennen.">
        <Textarea id="recipe-steps" rows={7} value={v.steps} onChange={(e) => set("steps", e.target.value)} />
      </Field>
      <Field label="Schlagwörter" htmlFor="recipe-tags" hint="Mit Komma getrennt, z. B. schnell, vegetarisch, Kinderliebling">
        <Input id="recipe-tags" value={v.tags} onChange={(e) => set("tags", e.target.value)} />
      </Field>
      <Field label="Kurzbeschreibung" htmlFor="recipe-desc">
        <Textarea id="recipe-desc" rows={2} value={v.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <Field label="Eigene Notizen" htmlFor="recipe-notes" hint="z. B. „Kinder mögen es mit weniger Chili“">
        <Textarea id="recipe-notes" rows={2} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Quelle (Link)" htmlFor="recipe-source" error={errors.sourceUrl}>
          <Input id="recipe-source" type="url" value={v.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Bild (Link)" htmlFor="recipe-image" error={errors.imageUrl}>
          <Input id="recipe-image" type="url" value={v.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} placeholder="optional, https://…" />
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {v.id ? (
          confirm ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteRecipe(v.id!);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    router.push("/essen?tab=rezepte");
                  }
                })
              }
            >
              Rezept wirklich löschen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {v.id ? "Speichern" : "Rezept speichern"}
        </Button>
      </div>
    </form>
  );
}
