/**
 * Regelbasierte Vorschläge für Folgeaufgaben aus Terminen.
 * (In Phase 7 ergänzt der KI-Assistent diese Vorschläge.)
 * Der Nutzer bestätigt jede Aufgabe, bevor sie angelegt wird.
 */

export interface FollowUpSuggestion {
  title: string;
  /** Tage relativ zum Termin (negativ = vorher) */
  offsetDays: number;
}

interface Rule {
  match: RegExp;
  exclude?: RegExp;
  tasks: FollowUpSuggestion[];
}

const RULES: Rule[] = [
  {
    match: /kinder\s?geburtstag|geburtstagsfeier|geburtstagsparty/i,
    tasks: [
      { title: "Geschenk besorgen", offsetDays: -5 },
      { title: "Kuchen vorbereiten", offsetDays: -1 },
      { title: "Geschenk einpacken", offsetDays: -1 },
    ],
  },
  {
    match: /geburtstag/i,
    exclude: /kinder\s?geburtstag|geburtstagsfeier|geburtstagsparty/i,
    tasks: [
      { title: "Geschenk besorgen", offsetDays: -5 },
      { title: "Glückwunschkarte schreiben", offsetDays: -1 },
    ],
  },
  {
    match: /hochzeit|taufe|kommunion|konfirmation|firmung/i,
    tasks: [
      { title: "Geschenk besorgen", offsetDays: -7 },
      { title: "Kleidung bereitlegen", offsetDays: -2 },
    ],
  },
  {
    match: /arzt|ärztin|zahnarzt|kinderarzt|\bu\d{1,2}\b|impf|vorsorge|klinik|praxis/i,
    tasks: [
      { title: "Versichertenkarte und Impfpass bereitlegen", offsetDays: -1 },
      { title: "Fragen für den Termin notieren", offsetDays: -2 },
    ],
  },
  {
    match: /elternabend|elterngespräch|entwicklungsgespräch|sprechstunde/i,
    tasks: [{ title: "Fragen und Themen notieren", offsetDays: -1 }],
  },
  {
    match: /urlaub|reise|ferienhaus|flug/i,
    tasks: [
      { title: "Packliste erstellen", offsetDays: -7 },
      { title: "Nachbarn wegen Post und Pflanzen fragen", offsetDays: -5 },
      { title: "Reiseunterlagen bereitlegen", offsetDays: -1 },
    ],
  },
  {
    match: /schwimm/i,
    tasks: [{ title: "Schwimmsachen packen", offsetDays: -1 }],
  },
  {
    match: /ausflug|wanderung|wandern|zoo|freizeitpark/i,
    tasks: [{ title: "Proviant und Wechselkleidung packen", offsetDays: -1 }],
  },
  {
    match: /sommerfest|weihnachtsfeier|laternen|st\.? martin|basar|flohmarkt|grillfest/i,
    tasks: [{ title: "Mitbringsel vorbereiten", offsetDays: -1 }],
  },
  {
    match: /\btüv\b|hauptuntersuchung|inspektion|werkstatt|reifenwechsel/i,
    tasks: [{ title: "Fahrzeugschein und Unterlagen bereitlegen", offsetDays: -1 }],
  },
];

export function suggestFollowUps(title: string, description = ""): FollowUpSuggestion[] {
  const text = `${title} ${description}`;
  const seen = new Set<string>();
  const out: FollowUpSuggestion[] = [];
  for (const rule of RULES) {
    if (!rule.match.test(text) || rule.exclude?.test(text)) continue;
    for (const t of rule.tasks) {
      if (seen.has(t.title)) continue;
      seen.add(t.title);
      out.push(t);
    }
  }
  return out;
}
