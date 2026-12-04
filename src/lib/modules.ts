import type { Database } from "@/types/database";

export type AppModule = Database["public"]["Enums"]["app_module"];
export type AccessLevel = Database["public"]["Enums"]["access_level"];
export type FamilyRole = Database["public"]["Enums"]["family_role"];

export type ModuleStatus = "available" | "planned";

export interface NavArea {
  key: string;
  label: string;
  href: string;
  /** Berechtigungsmodul, das für die Anzeige mindestens gelesen werden darf */
  module: AppModule;
  /** Tailwind-Textklasse der Bereichsfarbe */
  accent: string;
  /** Tailwind-Hintergrundklasse der Bereichsfarbe */
  accentBg: string;
  status: ModuleStatus;
  /** Phase der Roadmap, in der der Bereich umgesetzt wird */
  phase: number;
  /** Erscheint in der mobilen Tab-Leiste */
  primaryMobile?: boolean;
}

/**
 * Zentrale Definition der Hauptnavigation.
 * Bereiche mit status "planned" werden sichtbar, aber deaktiviert und klar als
 * "geplant" markiert angezeigt – es gibt keine leeren Platzhalterseiten.
 */
export const NAV_AREAS: NavArea[] = [
  { key: "dashboard", label: "Übersicht", href: "/", module: "dashboard", accent: "text-accent-dashboard", accentBg: "bg-accent-dashboard", status: "available", phase: 1, primaryMobile: true },
  { key: "calendar", label: "Kalender", href: "/kalender", module: "calendar", accent: "text-accent-calendar", accentBg: "bg-accent-calendar", status: "available", phase: 2, primaryMobile: true },
  { key: "meals", label: "Essen", href: "/essen", module: "meals", accent: "text-accent-meals", accentBg: "bg-accent-meals", status: "available", phase: 3, primaryMobile: true },
  { key: "shopping", label: "Einkauf", href: "/einkauf", module: "shopping", accent: "text-accent-shopping", accentBg: "bg-accent-shopping", status: "available", phase: 3, primaryMobile: true },
  { key: "household", label: "Haushalt", href: "/haushalt", module: "household", accent: "text-accent-household", accentBg: "bg-accent-household", status: "available", phase: 2 },
  { key: "finance", label: "Finanzen", href: "/finanzen", module: "finance", accent: "text-accent-finance", accentBg: "bg-accent-finance", status: "available", phase: 4 },
  { key: "trips", label: "Ausflüge", href: "/ausfluege", module: "trips", accent: "text-accent-trips", accentBg: "bg-accent-trips", status: "available", phase: 5 },
  { key: "documents", label: "Dokumente", href: "/dokumente", module: "documents", accent: "text-accent-documents", accentBg: "bg-accent-documents", status: "available", phase: 6 },
  { key: "contacts", label: "Kontakte", href: "/kontakte", module: "family", accent: "text-accent-family", accentBg: "bg-accent-family", status: "available", phase: 6 },
  { key: "family", label: "Familie", href: "/familie", module: "family", accent: "text-accent-family", accentBg: "bg-accent-family", status: "available", phase: 1 },
  { key: "ai", label: "Assistent", href: "/assistent", module: "ai", accent: "text-accent-ai", accentBg: "bg-accent-ai", status: "available", phase: 7 },
];

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: "Übersicht",
  calendar: "Kalender & Termine",
  meals: "Essen & Rezepte",
  shopping: "Einkauf & Vorräte",
  household: "Haushalt & Aufgaben",
  finance: "Finanzen",
  trips: "Urlaub & Ausflüge",
  family: "Familie & Kontakte",
  documents: "Dokumente",
  ai: "KI-Assistent",
  settings: "Familieneinstellungen",
};

export const ALL_MODULES = Object.keys(MODULE_LABELS) as AppModule[];

export const ROLE_LABELS: Record<FamilyRole, string> = {
  admin: "Administrator",
  parent: "Elternteil",
  child: "Kind",
  caregiver: "Betreuungsperson",
};

export const ROLE_DESCRIPTIONS: Record<FamilyRole, string> = {
  admin: "Voller Zugriff, verwaltet Mitglieder, Rollen und Einstellungen.",
  parent: "Organisiert den Familienalltag inklusive Finanzen und Dokumenten.",
  child: "Sieht Familienplan und eigene Aufgaben – keine sensiblen Daten.",
  caregiver: "Sieht nur ausdrücklich freigegebene Informationen.",
};

export const ACCESS_LABELS: Record<AccessLevel, string> = {
  none: "Kein Zugriff",
  read: "Lesen",
  write: "Bearbeiten",
};

const ORDER: Record<AccessLevel, number> = { none: 0, read: 1, write: 2 };

export function hasAccess(level: AccessLevel | undefined, min: AccessLevel) {
  return ORDER[level ?? "none"] >= ORDER[min];
}

export type PermissionMap = Record<AppModule, AccessLevel>;

/** Spiegel der SQL-Funktion public.default_access – nur zur Anzeige. */
export function defaultAccess(role: FamilyRole, module: AppModule): AccessLevel {
  switch (role) {
    case "admin":
      return "write";
    case "parent":
      return module === "settings" ? "read" : "write";
    case "child":
      if (module === "shopping" || module === "household") return "write";
      if (["dashboard", "calendar", "meals", "trips", "family", "ai"].includes(module)) return "read";
      return "none";
    case "caregiver":
      return ["dashboard", "calendar", "family", "ai"].includes(module) ? "read" : "none";
  }
}
