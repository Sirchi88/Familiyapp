/**
 * Optionaler CSV-Import aus dem Online-Banking. Kein bankspezifisches Format
 * wird vorausgesetzt: Trennzeichen und Spalten werden erkannt und können vom
 * Nutzer angepasst werden. Es wird nichts automatisch gebucht.
 */
import { parseAmount, parseDate } from "@/lib/money";

export interface CsvTable {
  delimiter: string;
  headers: string[];
  rows: string[][];
}

export interface ColumnMapping {
  date: number;
  amount: number;
  description: number;
  counterparty: number | null;
}

export interface CsvTransaction {
  date: string;
  amount: number; // vorzeichenbehaftet
  description: string;
  counterparty: string | null;
  hash: string;
}

/** Zerlegt CSV inkl. Anführungszeichen, Zeilenumbrüchen in Feldern und BOM. */
export function parseCsv(text: string, delimiter?: string): CsvTable {
  const src = text.replace(/^﻿/, "");
  const sample = src.split(/\r?\n/).slice(0, 20).join("\n");
  const delim = delimiter ?? ([";", "\t", ","].map((d) => [d, sample.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0]);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(field.trim());
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field.trim());
  if (row.some((f) => f !== "")) rows.push(row);

  // Kopfzeile = erste Zeile mit mindestens 3 Feldern, in der ein Datums- oder Betragswort steht
  const headerIdx = Math.max(0, rows.findIndex((r) => r.length >= 3 && r.some((f) => /datum|date|betrag|amount|buchung/i.test(f))));
  const headers = rows[headerIdx] ?? [];
  return { delimiter: delim, headers, rows: rows.slice(headerIdx + 1).filter((r) => r.length >= Math.min(3, headers.length)) };
}

const find = (headers: string[], patterns: RegExp[]) => {
  for (const p of patterns) {
    const i = headers.findIndex((h) => p.test(h));
    if (i >= 0) return i;
  }
  return -1;
};

/** Spalten anhand üblicher Überschriften erraten (z. B. „Buchungstag“, „Betrag“, „Verwendungszweck“). */
export function guessMapping(headers: string[]): ColumnMapping | null {
  const date = find(headers, [/^buchungs?tag$/i, /^buchungsdatum$/i, /buchung/i, /^datum$/i, /valuta|wertstellung/i, /date/i]);
  const amount = find(headers, [/^betrag/i, /umsatz/i, /amount/i, /soll.*haben|betrag/i]);
  const description = find(headers, [/verwendungszweck/i, /buchungstext/i, /beschreibung/i, /description|memo|purpose/i, /text/i]);
  const counterparty = find(headers, [/beg(ü|ue)nstigter|zahlungspflichtiger/i, /zahlungsbeteiligte|name/i, /empf(ä|ae)nger|auftraggeber/i, /payee|counterparty/i]);
  if (date < 0 || amount < 0) return null;
  return { date, amount, description: description >= 0 ? description : counterparty >= 0 ? counterparty : amount, counterparty: counterparty >= 0 ? counterparty : null };
}

/** Kurzer, stabiler Hash für die Duplikaterkennung (kein Sicherheitszweck). */
export function rowHash(parts: string[]) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const ch of parts.join("|")) {
    const c = ch.codePointAt(0)!;
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `csv:${h1.toString(16)}${h2.toString(16)}`;
}

export function toTransactions(table: CsvTable, m: ColumnMapping): { items: CsvTransaction[]; skipped: number } {
  const items: CsvTransaction[] = [];
  let skipped = 0;
  const seen = new Map<string, number>();
  for (const r of table.rows) {
    const date = parseDate(r[m.date] ?? "");
    const amount = parseAmount(r[m.amount] ?? "");
    if (!date || amount === null || amount === 0) {
      skipped++;
      continue;
    }
    const counterparty = m.counterparty !== null ? (r[m.counterparty] ?? "").replace(/\s+/g, " ").trim() || null : null;
    const description = ((r[m.description] ?? "").replace(/\s+/g, " ").trim() || counterparty || "Buchung").slice(0, 200);
    // Gleiche Zeilen in einer Datei (z. B. zwei gleiche Einkäufe) bekommen eine laufende Nummer
    const base = [date, amount.toFixed(2), description, counterparty ?? ""];
    const n = (seen.get(base.join("|")) ?? 0) + 1;
    seen.set(base.join("|"), n);
    items.push({ date, amount, description, counterparty: counterparty?.slice(0, 120) ?? null, hash: rowHash([...base, String(n)]) });
  }
  return { items, skipped };
}
