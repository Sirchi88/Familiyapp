import { addDays } from "@/lib/recurrence";
import { daysBetween, formatPlainDate, parsePlainDate } from "@/lib/dates";

export type PaymentInterval = "monthly" | "quarterly" | "halfyearly" | "yearly";

export const INTERVAL_LABELS: Record<PaymentInterval, string> = {
  monthly: "monatlich",
  quarterly: "vierteljährlich",
  halfyearly: "halbjährlich",
  yearly: "jährlich",
};

const PER_MONTH: Record<PaymentInterval, number> = { monthly: 1, quarterly: 1 / 3, halfyearly: 1 / 6, yearly: 1 / 12 };

/** Auf den Monat umgerechneter Betrag (für die Fixkosten-Übersicht). */
export const monthlyEquivalent = (amount: number, interval: PaymentInterval) => Math.round(amount * PER_MONTH[interval] * 100) / 100;

/** Letzter Tag, an dem gekündigt werden kann (Vertragsende minus Kündigungsfrist). */
export function noticeDeadline(contractEnd: string | null, noticeDays: number | null): string | null {
  if (!contractEnd || noticeDays === null) return null;
  return formatPlainDate(addDays(parsePlainDate(contractEnd), -noticeDays));
}

export type NoticeStatus = { deadline: string; daysLeft: number; level: "passed" | "urgent" | "soon" | "ok" };

/** Warnstufe: „urgent“ ≤ 14 Tage, „soon“ ≤ 45 Tage vor Ablauf der Kündigungsfrist. */
export function noticeStatus(contractEnd: string | null, noticeDays: number | null, today: string): NoticeStatus | null {
  const deadline = noticeDeadline(contractEnd, noticeDays);
  if (!deadline) return null;
  const daysLeft = daysBetween(parsePlainDate(today), parsePlainDate(deadline));
  const level = daysLeft < 0 ? "passed" : daysLeft <= 14 ? "urgent" : daysLeft <= 45 ? "soon" : "ok";
  return { deadline, daysLeft, level };
}

/** Monatsgrenzen „2026-12“ → erster und letzter Tag. */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("de-DE", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}
