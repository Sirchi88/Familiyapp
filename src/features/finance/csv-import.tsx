"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, FileUp, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { importTransactions } from "./actions";
import { suggestCategoryKey } from "./categorize";
import { guessMapping, parseCsv, toTransactions, type ColumnMapping, type CsvTable } from "./csv";
import type { CategoryView } from "./data";

const MAX_BYTES = 2_000_000;

/** Liest die Datei als UTF-8, bei Umlautfehlern als Windows-1252 (viele Banken exportieren so). */
async function readText(file: File) {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

/**
 * Optionaler Import einer CSV-Datei aus dem Online-Banking. Es gibt keine
 * Bankverbindung: Die Datei wird im Browser gelesen, der Nutzer prüft alle
 * Zeilen und bestätigt den Import.
 */
export function CsvImport({ categories, onDone }: { categories: CategoryView[]; onDone: () => void }) {
  const toast = useToast();
  const [table, setTable] = useState<CsvTable | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const byKey = useMemo(() => new Map(categories.filter((c) => c.key).map((c) => [c.key!, c.id])), [categories]);
  const parsed = useMemo(() => (table && mapping ? toTransactions(table, mapping) : null), [table, mapping]);
  const rows = useMemo(
    () =>
      (parsed?.items ?? []).map((t) => {
        const kind = t.amount < 0 ? ("expense" as const) : ("income" as const);
        const suggested = suggestCategoryKey(`${t.counterparty ?? ""} ${t.description}`, kind);
        return { ...t, kind, abs: Math.abs(t.amount), categoryId: overrides[t.hash] ?? (suggested ? (byKey.get(suggested) ?? "") : "") };
      }),
    [parsed, overrides, byKey],
  );
  const selected = rows.filter((r) => !excluded.has(r.hash));

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    if (!file) return;
    if (file.size > MAX_BYTES) return setError("Die Datei ist zu groß (max. 2 MB).");
    const t = parseCsv(await readText(file));
    const m = guessMapping(t.headers);
    if (t.rows.length === 0) return setError("In der Datei wurden keine Buchungszeilen gefunden.");
    setTable(t);
    setMapping(m ?? { date: 0, amount: Math.min(1, t.headers.length - 1), description: Math.min(2, t.headers.length - 1), counterparty: null });
    if (!m) setError("Spalten konnten nicht sicher erkannt werden – bitte unten zuordnen.");
    setOverrides({});
    setExcluded(new Set());
  };

  const submit = () =>
    start(async () => {
      const res = await importTransactions(
        selected.map((r) => ({ date: r.date, kind: r.kind, amount: r.abs, description: r.description, counterparty: r.counterparty, categoryId: r.categoryId || null, hash: r.hash })),
      );
      if (res.ok) {
        toast(res.message ?? "Importiert");
        onDone();
      } else toast(res.error ?? "Import fehlgeschlagen", "error");
    });

  const column = (label: string, key: keyof ColumnMapping, optional = false) =>
    table &&
    mapping && (
      <Field label={label} htmlFor={`csv-${key}`}>
        <Select
          id={`csv-${key}`}
          value={mapping[key] === null ? "" : String(mapping[key])}
          onChange={(e) => setMapping({ ...mapping, [key]: e.target.value === "" ? null : Number(e.target.value) })}
        >
          {optional && <option value="">– keine –</option>}
          {table.headers.map((h, i) => (
            <option key={i} value={i}>
              {h || `Spalte ${i + 1}`}
            </option>
          ))}
        </Select>
      </Field>
    );

  return (
    <div className="grid gap-4">
      <p className="flex gap-2 rounded-lg bg-surface-2 p-3 text-[13px] text-fg-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Optional: Exportiere im Online-Banking die Umsätze als CSV-Datei und wähle sie hier aus. Es wird keine Verbindung zur Bank hergestellt. Die Datei wird im
          Browser gelesen, gespeichert werden nur die Buchungen, die du bestätigst. Bereits importierte Zeilen werden erkannt.
        </span>
      </p>
      <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-strong text-[15px] font-medium hover:bg-surface-2">
        <FileUp className="size-5" aria-hidden /> {table ? "Andere Datei wählen" : "CSV-Datei auswählen"}
        <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {error && (
        <p className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      )}

      {table && mapping && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {column("Datum", "date")}
            {column("Betrag", "amount")}
            {column("Verwendungszweck", "description")}
            {column("Empfänger/Auftraggeber", "counterparty", true)}
          </div>
          <p className="text-sm text-fg-muted">
            {rows.length} Buchungen erkannt{parsed && parsed.skipped > 0 ? `, ${parsed.skipped} Zeilen ohne gültiges Datum/Betrag übersprungen` : ""}. Negative Beträge
            werden als Ausgabe, positive als Einnahme übernommen.
          </p>
          {rows.length > 0 && (
            <ul className="grid max-h-[45dvh] gap-1 overflow-y-auto rounded-lg border border-border p-1">
              {rows.map((r) => {
                const on = !excluded.has(r.hash);
                return (
                  <li key={r.hash} className={cn("grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md px-2 py-1.5", !on && "opacity-50")}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      aria-label={`${r.description} übernehmen`}
                      onClick={() =>
                        setExcluded((prev) => {
                          const next = new Set(prev);
                          if (next.has(r.hash)) next.delete(r.hash);
                          else next.add(r.hash);
                          return next;
                        })
                      }
                      className={cn("inline-flex size-6 items-center justify-center rounded-md border-2", on ? "border-accent-finance bg-accent-finance text-white" : "border-border-strong")}
                    >
                      {on && <Check className="size-3.5" aria-hidden />}
                    </button>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px]">{r.counterparty ?? r.description}</span>
                      <span className="block truncate text-[12px] text-fg-muted">
                        {new Date(`${r.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" })} · {r.description}
                      </span>
                      <Select
                        aria-label={`Kategorie für ${r.description}`}
                        value={r.categoryId}
                        onChange={(e) => setOverrides((p) => ({ ...p, [r.hash]: e.target.value }))}
                        className="mt-1 h-8 py-0 text-[13px]"
                      >
                        <option value="">Ohne Kategorie</option>
                        {categories
                          .filter((c) => c.kind === r.kind)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </Select>
                    </span>
                    <span className={cn("self-start text-[14px] font-medium tabular-nums", r.kind === "income" && "text-success")}>
                      {r.kind === "income" ? "+" : "−"}
                      {formatEuro(r.abs)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <Button onClick={submit} loading={pending} disabled={selected.length === 0}>
            {selected.length} {selected.length === 1 ? "Buchung" : "Buchungen"} importieren
          </Button>
        </>
      )}
    </div>
  );
}
