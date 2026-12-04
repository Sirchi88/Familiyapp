import type { AppModule } from "@/lib/modules";

export type TileId =
  | "setup"
  | "weather"
  | "birthdays"
  | "family"
  | "events"
  | "tasks"
  | "meals"
  | "shopping"
  | "budget"
  | "activities"
  | "reminders";

export interface TileDefinition {
  id: TileId;
  title: string;
  description: string;
  /** Benötigtes Modul (mind. Leserecht), damit die Kachel angeboten wird */
  module: AppModule;
  /** Roadmap-Phase, ab der die Kachel echte Daten liefert */
  phase: number;
  available: boolean;
  defaultVisible: boolean;
  /** Breite im Raster ab Tablet */
  span: 1 | 2;
}

/**
 * Alle Dashboard-Kacheln. Nicht verfügbare Kacheln werden in der
 * Anpassungsansicht mit ihrer Phase angezeigt, aber nie mit Fantasiedaten gerendert.
 */
export const TILE_REGISTRY: TileDefinition[] = [
  { id: "setup", title: "Einrichtung", description: "Nächste Schritte für eure Familienzentrale", module: "dashboard", phase: 1, available: true, defaultVisible: true, span: 2 },
  { id: "weather", title: "Wetter", description: "Aktuelles Wetter und 7-Tage-Vorschau am Wohnort", module: "dashboard", phase: 1, available: true, defaultVisible: true, span: 1 },
  { id: "birthdays", title: "Geburtstage", description: "Anstehende Geburtstage in der Familie", module: "family", phase: 1, available: true, defaultVisible: true, span: 1 },
  { id: "family", title: "Familie", description: "Alle Familienmitglieder auf einen Blick", module: "family", phase: 1, available: true, defaultVisible: true, span: 1 },
  { id: "events", title: "Nächste Termine", description: "Termine heute und in den kommenden Tagen", module: "calendar", phase: 2, available: true, defaultVisible: true, span: 2 },
  { id: "tasks", title: "Aufgaben", description: "Offene Tagesaufgaben im Haushalt", module: "household", phase: 2, available: true, defaultVisible: true, span: 1 },
  { id: "meals", title: "Essensplan", description: "Was heute und diese Woche gekocht wird", module: "meals", phase: 3, available: true, defaultVisible: true, span: 1 },
  { id: "shopping", title: "Einkauf", description: "Status der Einkaufsliste", module: "shopping", phase: 3, available: true, defaultVisible: true, span: 1 },
  { id: "budget", title: "Monatsbudget", description: "Ausgaben und verfügbares Budget", module: "finance", phase: 4, available: true, defaultVisible: true, span: 1 },
  { id: "activities", title: "Familienaktivitäten", description: "Geplante Ausflüge und Ereignisse", module: "trips", phase: 5, available: true, defaultVisible: true, span: 2 },
  { id: "reminders", title: "Fristen & Erinnerungen", description: "Fällige Rechnungen, Impftermine und ablaufende Dokumente", module: "documents", phase: 6, available: true, defaultVisible: true, span: 1 },
];

export const TILE_IDS = TILE_REGISTRY.map((t) => t.id);
