/**
 * Erste Kategorie-Vorschläge für importierte oder erfasste Buchungen anhand des
 * Empfängers/Verwendungszwecks. Jeder Vorschlag ist im Import änderbar.
 */
const RULES: [string, RegExp][] = [
  ["groceries", /\b(aldi|lidl|penny|kaufland|rewe|edeka|netto|norma|tegut|globus|real|marktkauf|v-markt|feneberg|metzgerei|b(ä|ae)ckerei|wochenmarkt|hofladen)\b/i],
  ["drugstore", /\b(dm[- ]drogerie|dm-markt|rossmann|m(ü|ue)ller drogerie|budni|ikea|obi|bauhaus|hornbach|toom|hagebau)\b/i],
  ["mobility", /\b(aral|shell|esso|jet|total|avia|tankstelle|agip|omv|deutsche bahn|db vertrieb|mvv|flixbus|adac|kfz|werkstatt|parkhaus|parken)\b/i],
  ["subscriptions", /\b(netflix|spotify|disney|amazon prime|prime video|apple\.com|icloud|google \*|youtube|dazn|sky|audible|telekom|vodafone|o2|1&1|congstar)\b/i],
  ["insurance", /\b(versicherung|allianz|huk|ergo|axa|debeka|devk|r\+v|generali|signal iduna|lvm)\b/i],
  ["energy", /\b(stadtwerke|strom|gas|wasser|lechwerke|lew|e\.on|eon|eprimo|vattenfall|enbw|erdgas)\b/i],
  ["housing", /\b(miete|hausgeld|nebenkosten|grundsteuer|rundfunk|gez|beitragsservice|abfall|m(ü|ue)llgeb)\b/i],
  ["health", /\b(apotheke|arzt|zahnarzt|praxis|klinik|optiker|fielmann|physio)\b/i],
  ["kids", /\b(kita|kindergarten|krippe|schule|tagesmutter|mytoys|spielwaren|jako-o|windeln)\b/i],
  ["clothing", /\b(h&m|zara|c&a|zalando|deichmann|primark|kik|tk maxx|about you)\b/i],
  ["leisure", /\b(kino|freizeitpark|zoo|schwimmbad|therme|museum|eventim|restaurant|pizzeria|mcdonald|burger king|cafe|caf(é|e)|eisdiele)\b/i],
  ["vacation", /\b(hotel|booking\.com|airbnb|ferienwohnung|lufthansa|ryanair|eurowings|tui|check24 reise)\b/i],
  ["salary", /\b(gehalt|lohn|bez(ü|ue)ge|entgelt)\b/i],
  ["child_benefit", /\b(kindergeld|familienkasse)\b/i],
];

export function suggestCategoryKey(text: string, kind: "expense" | "income"): string | null {
  for (const [key, re] of RULES) {
    const isIncome = key === "salary" || key === "child_benefit";
    if (isIncome !== (kind === "income")) continue;
    if (re.test(text)) return key;
  }
  return null;
}
