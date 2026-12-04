import { daysBetween, parsePlainDate } from "@/lib/dates";

export const DOCUMENT_KINDS = ["contract", "invoice", "vaccination", "insurance", "medical", "identity", "school", "warranty", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const KIND_LABELS: Record<DocumentKind, string> = {
  contract: "Vertrag",
  invoice: "Rechnung",
  vaccination: "Impfpass",
  insurance: "Versicherung",
  medical: "Arzt & Gesundheit",
  identity: "Ausweis & Urkunde",
  school: "Kita & Schule",
  warranty: "Garantie & Kaufbeleg",
  other: "Sonstiges",
};

export const KIND_EMOJI: Record<DocumentKind, string> = {
  contract: "📝",
  invoice: "🧾",
  vaccination: "💉",
  insurance: "🛡️",
  medical: "🩺",
  identity: "🪪",
  school: "🎒",
  warranty: "🔧",
  other: "📄",
};

/** Beschriftung des Fälligkeitsdatums je Dokumentart. */
export const DUE_LABELS: Record<DocumentKind, string> = {
  contract: "Erinnern am",
  invoice: "Zahlbar bis",
  vaccination: "Nächste Impfung",
  insurance: "Erinnern am",
  medical: "Nächster Termin",
  identity: "Gültig bis",
  school: "Erinnern am",
  warranty: "Garantie bis",
  other: "Erinnern am",
};

export const isDocumentKind = (v: string): v is DocumentKind => (DOCUMENT_KINDS as readonly string[]).includes(v);

export type DueLevel = "overdue" | "today" | "soon" | "later";

/**
 * Fälligkeitsstatus. Bezahlte Rechnungen sind erledigt. Ausweise warnen
 * früher (90 Tage), weil ein neuer Pass Wochen dauert.
 */
export function dueStatus(doc: { kind: DocumentKind; dueDate: string | null; paid: boolean }, today: string): { level: DueLevel; days: number } | null {
  if (!doc.dueDate) return null;
  if (doc.kind === "invoice" && doc.paid) return null;
  const days = daysBetween(parsePlainDate(today), parsePlainDate(doc.dueDate));
  const soonWindow = doc.kind === "identity" ? 90 : 14;
  const level: DueLevel = days < 0 ? "overdue" : days === 0 ? "today" : days <= soonWindow ? "soon" : "later";
  return { level, days };
}

export function dueText(kind: DocumentKind, days: number) {
  if (days < 0) return kind === "invoice" ? `seit ${-days} ${-days === 1 ? "Tag" : "Tagen"} überfällig` : `seit ${-days} ${-days === 1 ? "Tag" : "Tagen"} fällig`;
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  return `in ${days} Tagen`;
}

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;

export function checkFile(file: { size: number; type: string }): string | null {
  if (file.size <= 0) return "Die Datei ist leer.";
  if (file.size > MAX_FILE_BYTES) return "Die Datei ist zu groß (max. 20 MB).";
  if (!(ALLOWED_FILE_TYPES as readonly string[]).includes(file.type)) return "Bitte ein PDF oder Foto (JPG, PNG, HEIC, WebP) wählen.";
  return null;
}

/** Sicherer Dateiname für den Speicherpfad (keine Pfadtrenner, keine Sonderzeichen). */
export function safeFileName(raw: string) {
  // Nur den eigentlichen Dateinamen behalten (keine Pfadbestandteile)
  const name = raw.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) : "";
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "dokument"}${ext ? `.${ext}` : ""}`;
}

/** Erwartetes Pfadformat: <family_id>/<uuid>/<dateiname> */
export function isValidStoragePath(path: string, familyId: string) {
  const parts = path.split("/");
  return parts.length === 3 && parts[0] === familyId && /^[0-9a-f-]{36}$/.test(parts[1]) && parts[2] === safeFileName(parts[2]) && parts[2].length > 0;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
