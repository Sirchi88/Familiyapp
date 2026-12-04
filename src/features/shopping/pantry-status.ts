import { addDays } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";

export type ExpiryStatus = "expired" | "soon" | null;

/** Abgelaufen bzw. läuft in den nächsten `days` Tagen ab. */
export function expiryStatus(bestBefore: string | null, today: string, days = 3): ExpiryStatus {
  if (!bestBefore) return null;
  if (bestBefore < today) return "expired";
  return bestBefore <= formatPlainDate(addDays(parsePlainDate(today), days)) ? "soon" : null;
}

export function isLow(item: { quantity: number | null; minQuantity: number | null }) {
  return item.minQuantity !== null && item.minQuantity > 0 && (item.quantity ?? 0) <= item.minQuantity;
}

/** Schrittweite für +/- je Einheit. */
export function stepFor(unit: string | null) {
  return unit === "g" || unit === "ml" ? 100 : 1;
}
