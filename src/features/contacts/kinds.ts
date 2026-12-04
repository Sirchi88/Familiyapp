export const CONTACT_KINDS = ["doctor", "childcare", "family", "emergency", "babysitter", "trades", "authority", "other"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

export const CONTACT_LABELS: Record<ContactKind, string> = {
  doctor: "Ärzte & Gesundheit",
  childcare: "Kita & Schule",
  family: "Familie & Freunde",
  emergency: "Notfall",
  babysitter: "Betreuung",
  trades: "Handwerk & Service",
  authority: "Ämter & Versicherung",
  other: "Sonstiges",
};

export const CONTACT_EMOJI: Record<ContactKind, string> = {
  doctor: "🩺",
  childcare: "🎒",
  family: "👪",
  emergency: "🚨",
  babysitter: "🧸",
  trades: "🔧",
  authority: "🏛️",
  other: "📇",
};

/**
 * Bundesweit feste Rufnummern (Deutschland). Der Giftnotruf ist regional –
 * für Bayern zuständig ist der Giftnotruf München.
 */
export const EMERGENCY_NUMBERS = [
  { label: "Notruf (Feuerwehr, Rettungsdienst)", number: "112" },
  { label: "Polizei", number: "110" },
  { label: "Ärztlicher Bereitschaftsdienst", number: "116117" },
  { label: "Giftnotruf München (Bayern)", number: "089 19240" },
] as const;

/** Telefonnummer für tel:-Links (nur Ziffern und führendes +). */
export function telHref(phone: string) {
  const trimmed = phone.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return `tel:${plus}${trimmed.replace(/\D/g, "")}`;
}
