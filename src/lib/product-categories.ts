/**
 * Warengruppen in der typischen Reihenfolge eines deutschen Supermarkts
 * (Obst & Gemüse am Eingang, Drogerie am Ende). Spiegel der SQL-Funktion
 * public.is_product_category.
 */
export const PRODUCT_CATEGORIES = [
  "produce",
  "bakery",
  "dairy",
  "meat",
  "frozen",
  "staples",
  "canned",
  "baking",
  "breakfast",
  "snacks",
  "drinks",
  "drugstore",
  "household",
  "baby",
  "other",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  produce: "Obst & Gemüse",
  bakery: "Brot & Backwaren",
  dairy: "Milch, Käse & Eier",
  meat: "Fleisch, Wurst & Fisch",
  frozen: "Tiefkühl",
  staples: "Nudeln, Reis & Trockenes",
  canned: "Konserven & Gläser",
  baking: "Backen & Gewürze",
  breakfast: "Frühstück & Aufstriche",
  snacks: "Süßes & Snacks",
  drinks: "Getränke",
  drugstore: "Drogerie",
  household: "Haushalt",
  baby: "Baby & Kind",
  other: "Sonstiges",
};

export const CATEGORY_EMOJI: Record<ProductCategory, string> = {
  produce: "🥕",
  bakery: "🥖",
  dairy: "🧀",
  meat: "🥩",
  frozen: "🧊",
  staples: "🍝",
  canned: "🥫",
  baking: "🧂",
  breakfast: "🍯",
  snacks: "🍫",
  drinks: "🥤",
  drugstore: "🧴",
  household: "🧽",
  baby: "🍼",
  other: "🛒",
};

export const isProductCategory = (v: unknown): v is ProductCategory => PRODUCT_CATEGORIES.includes(v as ProductCategory);

/**
 * Stichwörter für eine erste Zuordnung neuer Artikel. Die Familie kann jede
 * Zuordnung ändern; die Wahl wird pro Produkt gespeichert und hat Vorrang.
 * Reihenfolge ist wichtig: spezifischere Gruppen zuerst.
 */
const KEYWORDS: [ProductCategory, RegExp][] = [
  ["frozen", /tiefkühl|\btk\b|\beis\b|eiscreme|speiseeis|pommes|fischstäbchen|tiefgefroren|gefrier/i],
  ["baby", /windel|babynahrung|babybrei|feuchttücher|schnuller|gläschen|pre-?milch|folgemilch/i],
  ["drugstore", /zahnpasta|zahnbürste|shampoo|duschgel|seife|deo|creme|sonnencreme|rasier|tampon|binden|watte|pflaster|toilettenpapier|klopapier|taschentücher|haarspray|lotion|zahnseide/i],
  ["household", /spülmittel|spülmaschinentabs|tabs|waschmittel|weichspüler|müllbeutel|küchenrolle|alufolie|frischhaltefolie|backpapier|schwamm|putzmittel|reiniger|glühbirne|batterie|kerze|servietten|gefrierbeutel/i],
  ["drinks", /wasser(?!melone)|sprudel|saft|schorle|limo|cola|bier|wein|sekt|tee\b|kaffee|kakao|getränk|smoothie|eistee|sirup/i],
  ["dairy", /(?<!kokos)milch|joghurt|jogurt|quark|käse|(?<!erdnuss)butter|sahne|schmand|crème fraîche|creme fraiche|frischkäse|mozzarella|parmesan|feta|gouda|\beier?\b|skyr|kefir|buttermilch|margarine|mascarpone|ricotta/i],
  ["meat", /fleisch|hähnchen|huhn|hühnchen|pute|rind|schwein|hack|wurst|schinken|salami|speck|lachs|thunfisch(?!.*dose)|fisch|garnele|shrimps|leberkäs|würstchen|bratwurst|wiener|steak|schnitzel|gyros|kassler|filet/i],
  ["bakery", /brot|brötchen|semmel|toast|baguette|croissant|brezel|breze|laugen|kuchen|zwieback|knäcke|wraps|tortilla|ciabatta/i],
  ["canned", /dose|konserve|passata|passierte|tomatenmark|gehackte tomaten|kokosmilch|kichererbsen|kidneybohnen|mais.*dose|gurken.*glas|essiggurken|oliven|pesto|apfelmus|sauerkraut/i],
  ["breakfast", /marmelade|konfitüre|honig|nutella|nuss-nugat|müsli|cornflakes|haferflocken|porridge|aufstrich|erdnussbutter/i],
  ["produce", /apfel|äpfel|banane|birne|orange|zitrone|limette|mandarine|clementine|trauben|beere|kiwi|mango|ananas|melone|pfirsich|pflaume|kirsche|tomate|gurke|paprika|zucchini|aubergine|karotte|möhre|kartoffel|zwiebel|knoblauch|salat|spinat|brokkoli|blumenkohl|kohl|lauch|porree|sellerie|pilz|champignon|avocado|ingwer|kürbis|radieschen|rucola|petersilie|schnittlauch|basilikum|kräuter|spargel|mais(?!.*dose)|erbsen(?!.*dose)|bohnen(?!.*dose)|süßkartoffel|frühlingszwiebel|rote bete|obst|gemüse/i],
  ["snacks", /schokolade|chips|gummibärchen|kekse|keks|riegel|bonbon|süßigkeit|nüsse|studentenfutter|salzstangen|popcorn|cracker|waffeln/i],
  ["baking", /mehl|zucker|backpulver|hefe|vanille|puderzucker|speisestärke|stärke|salz|pfeffer|gewürz|paprikapulver|curry|zimt|oregano|essig|öl\b|olivenöl|rapsöl|brühe|senf|ketchup|mayo|sojasoße|sojasauce|kakao.*back|schokotropfen|streusel|gelatine/i],
  ["staples", /nudel|spaghetti|pasta|penne|fusilli|lasagne|reis|couscous|bulgur|quinoa|linsen|grieß|polenta|spätzle|gnocchi|mehl.*vollkorn/i],
];

export function guessCategory(name: string): ProductCategory {
  const n = name.toLowerCase();
  for (const [cat, re] of KEYWORDS) if (re.test(n)) return cat;
  return "other";
}
