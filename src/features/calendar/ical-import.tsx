"use client";

import { useRef, useState, useTransition } from "react";
import { FileUp, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { importIcal } from "./actions";
import type { CalendarCategory } from "./data";

/** iCal-Import per Datei oder Abo-Adresse. Erneuter Import aktualisiert statt zu duplizieren. */
export function IcalImport({
  categories,
  defaultCategoryKey,
  onDone,
  hint,
}: {
  categories: CalendarCategory[];
  defaultCategoryKey?: string;
  onDone?: () => void;
  hint?: React.ReactNode;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<"file" | "url">("file");
  const [url, setUrl] = useState("");
  const [categoryId, setCategoryId] = useState(categories.find((c) => c.key === defaultCategoryKey)?.id ?? "");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const run = (payload: { url?: string; content?: string }) =>
    start(async () => {
      const res = await importIcal({ ...payload, categoryId: categoryId || null });
      if (res.error) toast(res.error, "error");
      else {
        toast(`Import abgeschlossen: ${res.message}`);
        onDone?.();
      }
    });

  return (
    <div className="grid gap-4">
      {hint}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
        {(
          [
            ["file", "Datei (.ics)", FileUp],
            ["url", "Abo-Adresse", Link2],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMode(key)}
            className={cn("flex h-9 items-center justify-center gap-2 rounded-md text-sm font-medium text-fg-muted", mode === key && "bg-surface text-fg shadow-card")}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <Field label="Kategorie für importierte Termine" htmlFor="ical-cat">
        <Select id="ical-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Keine</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>

      {mode === "file" ? (
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (file.size > 2_000_000) return toast("Die Datei ist zu groß (max. 2 MB).", "error");
              run({ content: await file.text() });
            }}
          />
          <Button type="button" variant="outline" loading={pending} onClick={() => fileRef.current?.click()}>
            <FileUp className="size-4" aria-hidden /> Datei auswählen
          </Button>
        </>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run({ url });
          }}
        >
          <Field label="Adresse (https:// oder webcal://)" htmlFor="ical-url">
            <Input id="ical-url" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="webcal://…" />
          </Field>
          <Button type="submit" loading={pending} disabled={!url.trim()}>
            Importieren
          </Button>
        </form>
      )}
      <p className="text-[12px] text-fg-subtle">Bereits importierte Termine werden beim erneuten Import aktualisiert, nicht doppelt angelegt.</p>
    </div>
  );
}
