/** Geldbeträge: Rechnen in Cent, Anzeige in Euro (de-DE). */

const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const eurShort = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export const formatEuro = (amount: number, short = false) => (short ? eurShort : eur).format(amount);

/** Rundet auf Cent. */
export const roundCents = (n: number) => Math.round(n * 100) / 100;

/** Summiert ohne Gleitkomma-Fehler. */
export const sumAmounts = (values: number[]) => values.reduce((s, v) => s + Math.round(v * 100), 0) / 100;

/**
 * Liest deutsche und internationale Schreibweisen:
 * „12,50“, „1.234,56“, „-12,50 €“, „1,234.56“, „12.5“, „(12,50)“.
 * Gibt den vorzeichenbehafteten Betrag zurück oder null.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/\s|€|EUR/gi, "");
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith("-")) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma >= 0) {
    s = s.replace(/,/g, "");
  } else if (lastDot >= 0 && lastComma < 0) {
    // Nur Punkte: „1.234“ (Tausender) vs. „12.50“ (Dezimal)
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return roundCents(negative ? -n : n);
}

/** „31.12.2026“, „31.12.26“, „2026-12-31“ → „2026-12-31“ */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return valid(y, +m[2], +m[1]);
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return valid(+m[3], +m[1], +m[2]);
  return null;
}

function valid(y: number, mo: number, d: number) {
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
