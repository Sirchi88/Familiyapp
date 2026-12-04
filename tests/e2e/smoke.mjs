/**
 * End-to-End-Smoke-Test der Kernabläufe (Phase 1–8).
 * Voraussetzungen: lokale Supabase (npm run db:start) und laufende App (npm run dev/start).
 *   BASE_URL=http://localhost:3000 SCREENSHOT_DIR=./screenshots npm run test:e2e
 */
import { createRequire } from "node:module";
// Nutzt eine projektweite oder global installierte Playwright-Version
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { requests as aiRequests, startMockAnthropic } from "./mock-anthropic.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36);
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

// KI-Attrappe: App mit ANTHROPIC_BASE_URL=http://127.0.0.1:4010 und ANTHROPIC_API_KEY=$E2E_AI_KEY starten
const AI_KEY = process.env.E2E_AI_KEY ?? "sk-ant-test-e2e";
// Mitteilungsdienst: App mit CRON_SECRET=$E2E_CRON_SECRET starten (siehe SETUP.md)
const CRON_SECRET = process.env.E2E_CRON_SECRET ?? "e2e-cron-secret-0123456789";
const aiMock = await startMockAnthropic(4010);
const browser = await chromium.launch();
const results = [];
const openPages = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(["✓", name]);
  } catch (e) {
    results.push(["✗", name, e.message.split("\n")[0]]);
    if (SHOTS) for (const [i, p] of openPages.entries()) await p.screenshot({ path: `${SHOTS}/fehler-${i}.png`, fullPage: true }).catch(() => {});
    throw e;
  }
};

async function register(page, name, email, { navigate = true } = {}) {
  if (navigate) await page.goto(`${BASE}/registrieren`);
  else await page.waitForURL(/\/registrieren/);
  await page.fill("#displayName", name);
  await page.fill("#email", email);
  await page.fill("#password", "sicheres-passwort-1");
  await page.click("button[type=submit]");
}

try {
  // --- Elternteil A (iPhone) -------------------------------------------------
  const iphone = await browser.newContext({ ...devices["iPhone 14"], locale: "de-DE", timezoneId: "Europe/Berlin" });
  const a = await iphone.newPage();
  openPages.push(a);
  const errors = [];
  a.on("pageerror", (e) => errors.push(e.message));

  await step("Nicht angemeldet → Weiterleitung zur Anmeldung", async () => {
    await a.goto(`${BASE}/familie`);
    assert.match(a.url(), /\/login\?next=%2Ffamilie/);
    await shot(a, "01-login-iphone");
  });

  await step("Validierung im Registrierungsformular", async () => {
    await a.goto(`${BASE}/registrieren`);
    await a.click("button[type=submit]");
    await a.getByText("Bitte gib deinen Namen ein.").waitFor();
  });

  await step("Registrierung → Onboarding", async () => {
    await register(a, "Anna", `anna-${run}@test.local`);
    await a.waitForURL(/\/onboarding/);
    await shot(a, "02-onboarding-iphone");
  });

  await step("Familie anlegen → Dashboard", async () => {
    await a.fill("#familyName", "Familie Test");
    await a.click("button[type=submit]");
    await a.waitForURL(`${BASE}/`);
    await a.getByRole("heading", { name: /Anna/ }).waitFor();
    await a.getByText("Einrichtung").first().waitFor();
    await shot(a, "03-dashboard-iphone");
  });

  await step("Wetter-Kachel zeigt echten Zustand (kein Wohnort)", async () => {
    await a.getByText("Kein Wohnort hinterlegt").waitFor();
  });

  await step("Dashboard anpassen: Kachel ausblenden wird gespeichert", async () => {
    await a.getByRole("button", { name: "Dashboard anpassen" }).click();
    await a.getByRole("switch", { name: "Familienaktivitäten anzeigen" }).waitFor();
    await shot(a, "04-dashboard-anpassen-iphone");
    await a.getByRole("switch", { name: "Familie anzeigen" }).click();
    await a.waitForTimeout(800);
    await a.keyboard.press("Escape");
    await a.reload();
    await a.getByText("Kein Wohnort hinterlegt").waitFor();
    assert.equal(await a.getByRole("link", { name: "Verwalten" }).count(), 0, "Familien-Kachel sollte ausgeblendet sein");
    await a.getByRole("button", { name: "Dashboard anpassen" }).click();
    await a.getByRole("switch", { name: "Familie anzeigen" }).click();
    await a.waitForTimeout(800);
    await a.keyboard.press("Escape");
  });

  await step("Mehr-Menü: alle Bereiche erreichbar (kein toter Button)", async () => {
    await a.getByRole("button", { name: "Mehr" }).click();
    for (const label of ["Dokumente", "Kontakte", "Ausflüge", "Finanzen"]) await a.getByRole("link", { name: label }).waitFor();
    await a.getByRole("link", { name: "Assistent" }).click();
    await a.waitForURL(/\/assistent$/);
    await a.getByRole("heading", { name: "Assistent", level: 1 }).waitFor();
    await a.goto(`${BASE}/`);
  });

  await step("Kind ohne Konto mit Geburtstag anlegen", async () => {
    await a.goto(`${BASE}/familie`);
    await a.getByRole("button", { name: /hinzufügen/ }).click();
    await a.fill("#displayName", "Mia");
    await a.fill("#birthday", "2019-05-04");
    await a.getByRole("button", { name: "Hinzufügen" }).click();
    await a.getByText("Mitglied hinzugefügt").waitFor();
    await a.getByText("Ohne Konto", { exact: true }).waitFor();
    await shot(a, "05-familie-iphone");
  });

  let code;
  await step("Einladung für Elternteil erstellen", async () => {
    await a.getByRole("button", { name: "Einladung erstellen" }).click();
    await a.getByText("Einladung erstellt").waitFor();
    code = (await a.locator("#einladungen code").first().textContent()).trim();
    assert.match(code, /^[0-9A-F]{10}$/);
  });

  // --- Elternteil B (Desktop) -----------------------------------------------
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
  const b = await desktop.newPage();
  openPages.push(b);
  b.on("pageerror", (e) => errors.push(e.message));

  await step("Einladungslink → Registrierung → Beitritt", async () => {
    await b.goto(`${BASE}/einladung/${code}`);
    await b.waitForURL(/\/login/);
    await b.getByRole("link", { name: "Konto erstellen" }).click();
    await register(b, "Ben", `ben-${run}@test.local`, { navigate: false });
    await b.waitForURL(/\/onboarding\?code=/);
    assert.equal(await b.inputValue("#code"), code);
    await b.getByRole("button", { name: "Familie beitreten" }).click();
    await b.waitForURL(`${BASE}/`);
    await b.getByText("Familie Test").first().waitFor();
    await shot(b, "06-dashboard-desktop");
  });

  await step("Elternteil sieht Familie, darf aber keine Rollen verwalten", async () => {
    await b.goto(`${BASE}/einstellungen`);
    assert.equal(await b.getByText("Rollen & Berechtigungen").count(), 0);
    assert.equal(await b.locator("#familyName").isDisabled(), true);
  });

  await step("Einladung kann nicht erneut verwendet werden", async () => {
    await b.goto(`${BASE}/onboarding?code=${code}`);
    await b.getByRole("button", { name: "Familie beitreten" }).click();
    await b.getByText(/bereits verwendet|bereits Mitglied/).waitFor();
  });

  await step("Admin: Rollenmatrix sichtbar, Kind ohne Finanzzugriff", async () => {
    await a.goto(`${BASE}/einstellungen`);
    await a.getByText("Rollen & Berechtigungen").waitFor();
    assert.equal(await a.getByLabel("Kind: Finanzen").inputValue(), "none");
    await shot(a, "07-einstellungen-iphone");
  });


  // --- Phase 2: Kalender & Haushalt -----------------------------------------
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const createEvent = async (title) => {
    await b.goto(`${BASE}/kalender?ansicht=woche&datum=${tomorrow}`);
    await b.getByRole("button", { name: "Termin", exact: true }).click();
    await b.fill("#ev-title", title);
    await b.fill("#ev-start-date", tomorrow);
    await b.fill("#ev-start-time", "16:00");
    await b.fill("#ev-end-date", tomorrow);
    await b.fill("#ev-end-time", "17:00");
    await b.getByRole("dialog").getByRole("button", { name: /Mia/ }).first().click();
  };

  await step("Kalender: wöchentlichen Termin für Mia anlegen", async () => {
    await createEvent("Schwimmkurs");
    await b.selectOption("#ev-recurrence", "weekly");
    await b.getByRole("button", { name: "Termin erstellen" }).click();
    await b.getByText("Termin erstellt").waitFor();
    await b.keyboard.press("Escape");
    await b.getByText("Schwimmkurs").first().waitFor();
    await shot(b, "09-kalender-woche-desktop");
  });

  await step("Kalender: Terminkonflikt wird erkannt", async () => {
    await createEvent("Zahnarzt");
    await b.getByRole("button", { name: "Termin erstellen" }).click();
    await b.getByText("Terminkonflikt").waitFor();
    await shot(b, "10-kalender-konflikt-desktop");
    await b.getByRole("button", { name: "Trotzdem speichern" }).click();
    await b.getByText("Termin erstellt").waitFor();
  });

  await step("Kalender: Folgeaufgaben werden vorgeschlagen (Zahnarzt)", async () => {
    await b.getByText("Zahnarzt").first().click();
    await b.getByText(/Versichertenkarte/).first().waitFor();
    await shot(b, "11a-termin-detail-desktop");
    await b.getByRole("button", { name: /Aufgabe.*anlegen|Aufgaben.*anlegen/ }).click();
    await b.getByText(/Aufgaben? erstellt/).waitFor();
    await b.keyboard.press("Escape");
  });

  await step("Kalender: Monatsansicht mit Serie", async () => {
    await b.goto(`${BASE}/kalender?ansicht=monat&datum=${tomorrow}`);
    assert.ok((await b.getByText("Schwimmkurs").count()) >= 3, "Serie sollte mehrfach im Monat erscheinen");
    await shot(b, "11-kalender-monat-desktop");
  });

  await step("Haushalt: Aufgabe anlegen und abhaken", async () => {
    await b.goto(`${BASE}/haushalt`);
    await b.getByRole("button", { name: "Aufgabe", exact: true }).click();
    await b.fill("#task-title", "Bad putzen");
    await b.selectOption("#task-rec", "weekly");
    await b.getByRole("button", { name: "Aufgabe erstellen" }).click();
    await b.getByText("Aufgabe erstellt").waitFor();
    await shot(b, "12-haushalt-desktop");
    await b.getByRole("checkbox", { name: "Bad putzen erledigen" }).click();
    await b.getByText(/Erledigt – wieder fällig/).waitFor();
  });

  await step("Haushalt: Müll-Tab mit Importhinweis", async () => {
    await b.goto(`${BASE}/haushalt?tab=muell`);
    await b.getByText("Keine Abfuhrtermine").waitFor();
    await b.getByText(/Unterallgäu/).waitFor();
  });

  await step("Dashboard: Termine- und Aufgaben-Kacheln", async () => {
    await a.goto(`${BASE}/`);
    await a.getByText("Nächste Termine").waitFor();
    await a.getByText("Schwimmkurs").first().waitFor();
    await a.getByText("Aufgaben heute").waitFor();
    await shot(a, "13-dashboard-phase2-iphone");
  });

  await step("Haushalt auf dem iPhone", async () => {
    await a.goto(`${BASE}/haushalt?tab=raeume`);
    await a.getByText("Küche").waitFor();
    await shot(a, "14-haushalt-raeume-iphone");
    await a.goto(`${BASE}/kalender?ansicht=woche&datum=${tomorrow}`);
    await a.getByText("Schwimmkurs").filter({ visible: true }).first().waitFor();
    await shot(a, "15-kalender-iphone");
  });

  await step("Einstellungen: Bundesland (Standard Bayern)", async () => {
    await a.goto(`${BASE}/einstellungen`);
    assert.equal(await a.locator("#stateCode").inputValue(), "BY");
  });

  // --- Phase 3: Essen, Rezepte, Einkauf, Vorrat -------------------------------
  await step("Einkauf: Markt anlegen und Artikel per Schnelleingabe", async () => {
    await b.goto(`${BASE}/einkauf`);
    await b.getByText("Die Einkaufsliste ist leer").waitFor();
    await b.getByRole("button", { name: "Märkte" }).click();
    await b.getByRole("dialog").getByRole("button", { name: "Lidl" }).click();
    await b.getByText("Lidl hinzugefügt").waitFor();
    await b.keyboard.press("Escape");
    for (const [t, name] of [["2 kg Kartoffeln", "Kartoffeln"], ["Milch", "Milch"]]) {
      await b.getByLabel("Artikel hinzufügen").fill(t);
      // Button statt Enter: Bei offener Autovervollständigung übernimmt Enter nur den Vorschlag
      await b.getByRole("button", { name: "Hinzufügen", exact: true }).click();
      await b.getByText(`${name} hinzugefügt`).waitFor();
    }
    await b.getByText("Obst & Gemüse").waitFor();
    await b.getByText("Milch, Käse & Eier").waitFor();
    await b.getByText("2 kg", { exact: false }).first().waitFor();
  });

  let recipeUrl;
  await step("Rezept anlegen (Zutatenliste einfügen)", async () => {
    await b.goto(`${BASE}/essen?tab=rezepte`);
    await b.getByText("Noch keine Rezepte").waitFor();
    await b.getByRole("button", { name: "Rezept", exact: true }).click();
    await b.fill("#recipe-title", "Spaghetti Bolognese");
    await b.getByRole("button", { name: "Liste einfügen" }).click();
    await b.getByLabel("Zutatenliste einfügen").fill("500 g Spaghetti\n400 g Hackfleisch\n1 Prise Salz");
    await b.getByRole("button", { name: "Übernehmen" }).click();
    await b.fill("#recipe-steps", "Hackfleisch anbraten.\n\nNudeln kochen.");
    await b.getByRole("button", { name: "Rezept speichern" }).click();
    await b.waitForURL(/\/essen\/rezept\//);
    recipeUrl = b.url();
    await b.getByText("500 g").waitFor();
  });

  await step("Rezept: Portionen umrechnen", async () => {
    for (let i = 0; i < 4; i++) await b.getByRole("button", { name: "Mehr Portionen" }).first().click();
    await b.getByText("8 Portionen").waitFor();
    await b.getByText("1 kg").waitFor();
    await shot(b, "16-rezept-desktop");
    for (let i = 0; i < 4; i++) await b.getByRole("button", { name: "Weniger Portionen" }).first().click();
  });

  await step("Rezeptimport blockiert interne Adressen", async () => {
    await b.goto(`${BASE}/essen?tab=rezepte`);
    await b.getByRole("button", { name: "Rezept", exact: true }).click();
    await b.fill("#recipe-url", "https://localhost/rezept");
    await b.getByRole("button", { name: "Lesen" }).click();
    await b.getByText("Bitte eine öffentliche https-Adresse angeben.").waitFor();
    await b.keyboard.press("Escape");
  });

  await step("Essensplan: Rezept für heute eintragen", async () => {
    await b.goto(recipeUrl);
    await b.getByRole("button", { name: "In den Essensplan" }).click();
    await b.getByRole("button", { name: "Eintragen" }).click();
    await b.getByText("Im Essensplan eingetragen").waitFor();
    await b.goto(`${BASE}/essen`);
    await b.getByRole("link", { name: "Spaghetti Bolognese" }).waitFor();
    await shot(b, "17-essensplan-desktop");
  });

  await step("Prozess A: Zutaten der Woche auf die Einkaufsliste", async () => {
    await b.getByRole("button", { name: "Zutaten einkaufen" }).click();
    await b.getByText("Grundzutaten wie Salz").waitFor();
    assert.equal(await b.getByRole("checkbox", { name: /Salz/ }).getAttribute("aria-checked"), "false", "Salz nicht vorausgewählt");
    await shot(b, "18-zutaten-vorschau-desktop");
    await b.getByRole("button", { name: /2 Artikel auf die Einkaufsliste/ }).click();
    await b.getByText(/Artikel auf der Einkaufsliste/).waitFor();
  });

  await step("Einkauf abhaken, abschließen → Vorrat", async () => {
    await b.goto(`${BASE}/einkauf`);
    await b.getByRole("checkbox", { name: "Spaghetti abhaken" }).click();
    await b.getByRole("checkbox", { name: "Hackfleisch abhaken" }).click();
    await b.getByRole("checkbox", { name: "Kartoffeln abhaken" }).click();
    await b.getByText("Im Wagen · 3").waitFor();
    await shot(b, "19-einkaufsliste-desktop");
    await b.getByRole("button", { name: "Einkauf abschließen" }).click();
    await b.fill("#finish-amount", "54,30");
    await b.getByRole("dialog").getByLabel("Markt").selectOption({ label: "Lidl" });
    await b.getByRole("button", { name: "Abschließen" }).click();
    await b.getByText("3 Artikel in den Vorrat übernommen · 54,30 € als Lebensmittel-Ausgabe erfasst").waitFor();
    await b.goto(`${BASE}/einkauf?tab=vorrat`);
    await b.getByText("Spaghetti").waitFor();
    await b.getByText("Kühlschrank").first().waitFor();
    await shot(b, "20-vorrat-desktop");
  });

  await step("Gekocht → Vorrat wird verringert", async () => {
    await b.goto(`${BASE}/essen`);
    await b.getByRole("checkbox", { name: "Spaghetti Bolognese als gekocht markieren" }).click();
    await b.getByRole("button", { name: "Gekocht – Zutaten vom Vorrat abziehen" }).click();
    await b.getByText(/Guten Appetit! 2 Vorräte aktualisiert/).waitFor();
    await b.goto(`${BASE}/einkauf?tab=vorrat`);
    await b.getByText("Spaghetti").waitFor();
  });

  // --- Phase 4: Finanzen --------------------------------------------------------
  const berlin = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

  await step("Finanzen: Lebensmittel-Budget festlegen (Einkauf zählt mit)", async () => {
    await b.goto(`${BASE}/finanzen`);
    await b.getByText("Noch kein Monatsbudget").waitFor();
    await b.getByRole("button", { name: "Budget für Lebensmittel festlegen" }).click();
    assert.equal(await b.locator("#budget-cat option:checked").textContent(), "Lebensmittel");
    await b.fill("#budget-amount", "abc");
    await b.getByRole("button", { name: "Speichern" }).click();
    await b.getByText("Bitte einen gültigen Betrag eingeben, z. B. 600.").waitFor();
    await b.fill("#budget-amount", "600");
    await b.getByRole("button", { name: "Speichern" }).click();
    await b.getByText("Budget 600,00 € pro Monat gespeichert").waitFor();
    await b.getByText("54,30 € von 600 €").waitFor();
  });

  await step("Finanzen: Ausgabe von Hand erfassen", async () => {
    await b.getByRole("button", { name: "Buchung" }).click();
    await b.fill("#tx-amount", "12,50");
    await b.fill("#tx-desc", "Hustensaft");
    await b.selectOption("#tx-cat", { label: "Gesundheit" });
    await b.getByRole("button", { name: "Erfassen" }).click();
    await b.getByText("Ausgabe über 12,50 € erfasst").waitFor();
    await b.getByRole("tab", { name: "Buchungen" }).click();
    await b.getByText("Hustensaft").waitFor();
    await b.getByText(/Lebensmittel · Lidl · .* · Einkauf/).waitFor();
  });

  await step("Finanzen: optionaler CSV-Import mit Duplikaterkennung", async () => {
    const csv = [
      '"Buchungstag";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Betrag"',
      `"${berlin().split("-").reverse().join(".")}";"Kartenzahlung";"ALDI SUED";"-23,10"`,
      `"${berlin().split("-").reverse().join(".")}";"Abo";"Netflix International";"-13,99"`,
      `"${berlin().split("-").reverse().join(".")}";"Kindergeld";"Familienkasse";"255,00"`,
    ].join("\n");
    const importOnce = async () => {
      await b.getByRole("button", { name: "CSV importieren" }).click();
      await b.locator('input[type="file"]').setInputFiles({ name: "umsaetze.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "latin1") });
      await b.getByText("3 Buchungen erkannt").waitFor();
    };
    await importOnce();
    assert.equal(await b.getByLabel("Kategorie für Kartenzahlung").locator("option:checked").textContent(), "Lebensmittel");
    assert.equal(await b.getByLabel("Kategorie für Kindergeld").locator("option:checked").textContent(), "Kindergeld");
    await shot(b, "24-csv-import-desktop");
    await b.getByRole("button", { name: "3 Buchungen importieren" }).click();
    await b.getByText("3 Buchungen importiert").waitFor();
    await importOnce();
    await b.getByRole("button", { name: "3 Buchungen importieren" }).click();
    await b.getByText("0 Buchungen importiert, 3 bereits vorhanden").waitFor();
    await b.getByText("Netflix International").first().waitFor();
  });

  await step("Finanzen: Fixkosten anlegen und bewusst buchen", async () => {
    await b.getByRole("tab", { name: "Fixkosten" }).click();
    await b.getByText("Noch keine Fixkosten").waitFor();
    await b.getByRole("button", { name: "Fixkosten", exact: true }).click();
    await b.fill("#rec-name", "Kita-Gebühr");
    await b.fill("#rec-amount", "180");
    await b.fill("#rec-next", berlin());
    await b.selectOption("#rec-cat", { label: "Kinder" });
    await b.getByRole("button", { name: "Anlegen" }).click();
    await b.getByText("Kita-Gebühr angelegt").waitFor();
    // Vertrag mit Kündigungsfrist: Frist endet in 10 Tagen
    await b.getByRole("button", { name: "Fixkosten", exact: true }).click();
    await b.fill("#rec-name", "Handyvertrag");
    await b.fill("#rec-amount", "29,99");
    await b.fill("#rec-next", berlin(20));
    await b.fill("#rec-end", berlin(100));
    await b.fill("#rec-notice", "90");
    await b.getByRole("button", { name: "Anlegen" }).click();
    await b.getByText("Handyvertrag angelegt").waitFor();
    await b.getByText(/^Kündigung bis/).waitFor();
    await b.getByRole("button", { name: "1 fällige Zahlung jetzt buchen" }).click();
    await b.getByText("1 Zahlung gebucht").waitFor();
    await b.getByRole("button", { name: /fällige Zahlung jetzt buchen/ }).waitFor({ state: "detached" });
    await shot(b, "25-fixkosten-desktop");
  });

  await step("Finanzen: Sparziel anlegen und einzahlen", async () => {
    await b.getByRole("tab", { name: "Sparen" }).click();
    await b.getByRole("button", { name: "Sparziel", exact: true }).click();
    await b.fill("#goal-name", "Sommerurlaub");
    await b.fill("#goal-target", "2.000");
    await b.getByRole("button", { name: "Sparziel anlegen" }).click();
    await b.getByText("Sparziel „Sommerurlaub“ angelegt").waitFor();
    await b.getByRole("button", { name: "Einzahlen / Entnehmen" }).click();
    await b.fill("#deposit-amount", "150");
    await b.getByRole("button", { name: "Einzahlen", exact: true }).click();
    await b.getByText("Eingezahlt: 150,00 €").waitFor();
    await b.getByText("150,00 €", { exact: true }).waitFor();
  });

  await step("Finanzen: Übersicht mit Auswertung und Kündigungswarnung", async () => {
    await b.getByRole("tab", { name: "Übersicht" }).click();
    await b.getByText("Ausgaben nach Kategorie").waitFor();
    await b.getByText(/Handyvertrag.*kündbar bis/).waitFor();
    // Lebensmittel: 54,30 Einkauf + 23,10 Aldi
    await b.getByText("77,40 € von 600 €").waitFor();
    await b.getByRole("button", { name: "Tabelle" }).click();
    await b.getByRole("columnheader", { name: "Saldo" }).waitFor();
    await shot(b, "26-finanzen-desktop");
  });

  // --- Phase 5: Ausflüge, Orte, Packlisten -------------------------------------
  const tripDate = berlin(3);

  await step("Ausflüge: Ort speichern mit Google-Maps-Link", async () => {
    await b.goto(`${BASE}/ausfluege?tab=orte`);
    await b.getByText("Noch keine Orte gespeichert").waitFor();
    await b.getByRole("button", { name: "Ersten Ort speichern" }).click();
    await b.fill("#place-name", "Wildpark Testwald");
    await b.selectOption("#place-category", "animals");
    await b.fill("#place-address", "Waldweg 1, Mindelheim");
    await b.fill("#place-drive", "25");
    await b.fill("#place-website", "keine-url");
    await b.getByRole("button", { name: "Ort speichern" }).click();
    await b.getByRole("alert").getByText("Bitte eine gültige Webadresse (https://…) eingeben.").waitFor();
    await b.fill("#place-website", "");
    await b.getByRole("button", { name: "Ort speichern" }).click();
    await b.getByText("Wildpark Testwald gespeichert").waitFor();
    const href = await b.getByRole("link", { name: "Wildpark Testwald in Google Maps öffnen (externe Seite)" }).getAttribute("href");
    assert.equal(href, "https://www.google.com/maps/search/?api=1&query=Wildpark%20Testwald%2C%20Waldweg%201%2C%20Mindelheim");
    await b.getByText("25 Min.").waitFor();
  });

  await step("Ausflüge: planen → Kalender + Packliste aus Vorlagen", async () => {
    await b.getByRole("button", { name: "Planen" }).click();
    assert.equal(await b.locator("#outing-place option:checked").textContent(), "🐐 Wildpark Testwald");
    await b.getByRole("button", { name: "Ausflug planen" }).click();
    await b.getByRole("alert").getByText("Für einen geplanten Ausflug bitte ein Datum wählen.").waitFor();
    await b.fill("#outing-date", tripDate);
    await b.fill("#outing-start", "10:00");
    await b.getByRole("button", { name: "Ausflug planen" }).click();
    await b.getByText("Ausflug geplant · im Kalender eingetragen · Packliste mit 17 Sachen").waitFor();
    await b.waitForURL(/\/ausfluege\/[0-9a-f-]{36}$/);
    await b.getByRole("heading", { name: "Wildpark Testwald", level: 1 }).waitFor();
    await b.getByText("0 von 17 eingepackt").waitFor();
    await b.getByText("Steht im Familienkalender").waitFor();
  });

  await step("Packliste: abhaken, ergänzen, Vorlage übernehmen", async () => {
    await b.getByRole("checkbox", { name: "Trinkflaschen eingepackt" }).click();
    await b.getByText("1 von 17 eingepackt").waitFor();
    await b.getByLabel("Zur Packliste hinzufügen", { exact: true }).first().fill("Sandspielzeug, Sonnencreme");
    await b.getByRole("button", { name: "Zur Packliste hinzufügen" }).click();
    await b.getByText("Sandspielzeug hinzugefügt").waitFor();
    await b.getByLabel("Vorlage").selectOption({ label: "Schwimmbad & Badesee" });
    await b.getByRole("button", { name: "Vorlage übernehmen" }).click();
    await b.getByText("7 Sachen übernommen").waitFor();
    await b.getByText("1 von 25 eingepackt").waitFor();
    await shot(b, "30-ausflug-detail-desktop");
  });

  await step("Kalender zeigt den Ausflug", async () => {
    await b.goto(`${BASE}/kalender?ansicht=woche&datum=${tripDate}`);
    await b.getByText("Ausflug: Wildpark Testwald").first().waitFor();
  });

  await step("Ausflüge: Idee merken und als erlebt bewerten (Kosten → Finanzen)", async () => {
    await b.goto(`${BASE}/ausfluege`);
    await b.getByText("Für Wettertipps zu Ausflügen den Wohnort festlegen.").waitFor();
    await b.getByRole("button", { name: "Ausflug", exact: true }).click();
    await b.getByRole("radio", { name: "Als Idee merken" }).click();
    await b.fill("#outing-title", "Radtour zum Weiher");
    await b.getByRole("button", { name: "Idee merken" }).click();
    await b.getByText(/^Idee gemerkt/).waitFor();
    await b.getByRole("heading", { name: "Radtour zum Weiher", level: 1 }).waitFor();
    await b.getByRole("button", { name: "Erlebt" }).click();
    await b.getByRole("radio", { name: "5 von 5 Sternen" }).click();
    await b.fill("#complete-memory", "Enten gefüttert und Eis gegessen");
    await b.fill("#complete-cost", "24");
    await b.getByRole("button", { name: "Als erlebt speichern" }).click();
    await b.getByText("Schön war’s! · 24,00 € unter Freizeit gebucht").waitFor();
    await b.goto(`${BASE}/ausfluege?tab=erlebt`);
    await b.getByText("„Enten gefüttert und Eis gegessen“").waitFor();
    await b.goto(`${BASE}/finanzen?tab=buchungen`);
    await b.getByText("Ausflug: Radtour zum Weiher").waitFor();
  });

  // ---------------------------------------------------------------------------
  // Phase 6: Dokumente & Kontakte
  // ---------------------------------------------------------------------------
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

  await step("Dokumente: Impfpass als PDF ablegen (privater Speicher)", async () => {
    await b.goto(`${BASE}/dokumente`);
    await b.getByText("Noch keine Dokumente").waitFor();
    await b.getByRole("button", { name: /Impfpass/ }).click();
    await b.getByLabel("Datei auswählen").setInputFiles({ name: "evil.html", mimeType: "text/html", buffer: Buffer.from("<script>") });
    await b.getByRole("alert").getByText("Bitte ein PDF oder Foto (JPG, PNG, HEIC, WebP) wählen.").waitFor();
    await b.getByLabel("Datei auswählen").setInputFiles({ name: "Impfpass Mia.pdf", mimeType: "application/pdf", buffer: pdf });
    await b.getByText("Impfpass Mia.pdf").waitFor();
    assert.equal(await b.inputValue("#doc-title"), "Impfpass Mia");
    await b.fill("#doc-due", berlin(10));
    await b.fill("#doc-due-note", "Auffrischung laut Kinderarzt");
    await b.getByRole("button", { name: "Ablegen" }).click();
    await b.getByText("„Impfpass Mia“ abgelegt").waitFor();
    await b.getByText("in 10 Tagen").first().waitFor();
  });

  await step("Dokumente: Datei nur über kurzlebigen Link herunterladen", async () => {
    await b.getByRole("button", { name: /^Impfpass Mia/ }).first().click();
    const [download] = await Promise.all([b.waitForEvent("download"), b.getByRole("button", { name: "Herunterladen" }).click()]);
    assert.match(download.url(), /\/storage\/v1\/object\/sign\/documents\//);
    const file = await download.path();
    const { readFile } = await import("node:fs/promises");
    assert.equal((await readFile(file)).subarray(0, 5).toString(), "%PDF-");
    // Öffentlicher Zugriff ohne Signatur ist nicht möglich
    const publicUrl = download.url().replace("/object/sign/", "/object/public/").split("?")[0];
    const res = await fetch(publicUrl);
    assert.ok(res.status >= 400, `öffentlicher Abruf muss scheitern (Status ${res.status})`);
    await b.keyboard.press("Escape");
  });

  await step("Dokumente: Rechnung mit Fälligkeit, ins Haushaltsbuch buchen", async () => {
    await b.getByRole("button", { name: "Dokument", exact: true }).click();
    await b.selectOption("#doc-kind", "invoice");
    await b.fill("#doc-title", "Rechnung Kinderwagen");
    await b.fill("#doc-issuer", "Babymarkt");
    await b.fill("#doc-amount", "249,99");
    await b.fill("#doc-due", berlin(-2));
    await b.getByRole("button", { name: "Ablegen" }).click();
    await b.getByText("„Rechnung Kinderwagen“ abgelegt").waitFor();
    await b.getByText("seit 2 Tagen überfällig").first().waitFor();
    await shot(b, "34-dokumente-desktop");
    await b.getByRole("button", { name: /^Rechnung Kinderwagen/ }).first().click();
    await b.getByText("249,99 € · offen").waitFor();
    await b.getByRole("button", { name: "Buchen" }).click();
    await b.getByText("249,99 € gebucht und als bezahlt markiert").waitFor();
    await b.getByRole("dialog").waitFor({ state: "detached" });
    await b.getByText("seit 2 Tagen überfällig").waitFor({ state: "detached" });
    await b.getByRole("button", { name: /^Rechnung Kinderwagen/ }).first().click();
    await b.getByText("249,99 € · bezahlt").waitFor();
    await b.getByText("Im Haushaltsbuch gebucht.").waitFor();
    await b.keyboard.press("Escape");
  });

  await step("Kontakte: Kinderarzt mit Anruf-Link", async () => {
    await b.goto(`${BASE}/kontakte`);
    await b.getByText("Noch keine Kontakte").waitFor();
    assert.equal(await b.getByRole("link", { name: /Notruf/ }).first().getAttribute("href"), "tel:112");
    await b.getByRole("button", { name: "Ersten Kontakt anlegen" }).click();
    await b.fill("#contact-name", "Dr. Huber");
    await b.getByRole("button", { name: "Kontakt speichern" }).click();
    await b.getByRole("alert").getByText("Bitte mindestens Telefon, Handy, E-Mail oder Adresse angeben.").waitFor();
    await b.fill("#contact-role", "Kinderarzt");
    await b.fill("#contact-phone", "08261 / 12 34");
    await b.getByRole("switch", { name: "Wichtig", exact: true }).click();
    await b.getByRole("button", { name: "Kontakt speichern" }).click();
    await b.getByText("Dr. Huber gespeichert").waitFor();
    assert.equal(await b.getByRole("link", { name: "Dr. Huber anrufen: 08261 / 12 34" }).getAttribute("href"), "tel:082611234");
    await shot(b, "35-kontakte-desktop");
  });

  await step("Ausflüge auf dem iPhone + Dashboard-Kachel", async () => {
    await a.goto(`${BASE}/ausfluege`);
    await a.getByText("Wildpark Testwald").first().waitFor();
    await shot(a, "31-ausfluege-iphone");
    await a.getByText("Wildpark Testwald").first().click();
    await a.getByText("1 von 25 eingepackt").waitFor();
    await shot(a, "32-ausflug-detail-iphone");
    await a.goto(`${BASE}/ausfluege?tab=packlisten`);
    await a.getByText("Mit Kleinkind").waitFor();
    await a.goto(`${BASE}/`);
    await a.getByText("Familienaktivitäten").first().waitFor();
    await a.getByRole("link", { name: /^Wildpark Testwald/ }).waitFor();
    await a.getByRole("link", { name: /Ausflug: Wildpark/ }).waitFor();
    await shot(a, "33-dashboard-ausflug-iphone");
  });

  await step("Dashboard: Essens- und Einkaufskachel (iPhone)", async () => {
    await a.goto(`${BASE}/`);
    await a.getByText("Essensplan").first().waitFor();
    await a.getByRole("link", { name: "Spaghetti Bolognese" }).first().waitFor();
    await a.getByText(/offen/).first().waitFor();
    await shot(a, "21-dashboard-phase3-iphone");
    await a.goto(`${BASE}/einkauf`);
    await a.getByText("Milch").first().waitFor();
    await shot(a, "22-einkauf-iphone");
    await a.goto(`${BASE}/essen`);
    await shot(a, "23-essen-iphone");
  });

  await step("Dashboard-Budgetkachel und Finanzen auf dem iPhone", async () => {
    await a.goto(`${BASE}/`);
    await a.getByText("Monatsbudget").first().waitFor();
    await a.getByText("77,40 € von 600 €").waitFor();
    await shot(a, "27-dashboard-budget-iphone");
    await a.goto(`${BASE}/finanzen`);
    await a.getByText("Verlauf (6 Monate)").waitFor();
    await shot(a, "28-finanzen-iphone");
    await a.goto(`${BASE}/finanzen?tab=fixkosten`);
    await a.getByText("Kita-Gebühr").waitFor();
    await shot(a, "29-fixkosten-iphone");
  });

  // ---------------------------------------------------------------------------
  // Phase 7: KI-Assistent (gegen die lokale Test-Attrappe)
  // ---------------------------------------------------------------------------
  let aiConfigured = false;

  await step("Assistent: Frage mit echten Kalenderdaten", async () => {
    await b.goto(`${BASE}/assistent`);
    await b.getByRole("heading", { name: "Assistent", level: 1 }).waitFor();
    aiConfigured = (await b.getByText("noch nicht eingerichtet").count()) === 0;
    if (!aiConfigured) {
      console.log("  (KI nicht konfiguriert – nur Hinweis geprüft)");
      return;
    }
    await b.getByRole("button", { name: "Was steht morgen an?" }).click();
    await b.getByText(/Morgen steht an: .*Zahnarzt \(16:00–/).waitFor();
    await b.waitForURL(/\/assistent\?c=[0-9a-f-]{36}$/);
    const first = aiRequests.at(-2);
    const auth = first.headers["x-api-key"] ?? first.headers.authorization?.replace(/^Bearer /, "");
    assert.equal(auth, AI_KEY, "Schlüssel wird serverseitig gesendet");
    assert.equal(first.body.model, "claude-opus-5-5");
    assert.equal(first.body.fallbacks, "default");
    assert.match(JSON.stringify(first.body.system), /Erfinde nie/);
    const names = first.body.tools.map((t) => t.name);
    for (const t of ["get_calendar", "get_shopping_list", "propose_event", "propose_shopping_items"]) assert.ok(names.includes(t), t);
    assert.equal((await b.content()).includes(AI_KEY), false, "Schlüssel nie im Browser");
  });

  await step("Assistent: Einkaufs-Vorschlag erst nach Bestätigung speichern", async () => {
    if (!aiConfigured) return;
    await b.getByLabel("Frage an den Assistenten").fill("Setz Haferflocken und Bananen auf die Einkaufsliste");
    await b.keyboard.press("Enter");
    await b.getByText("2 Pck Haferflocken, Bananen").waitFor();
    await b.goto(`${BASE}/einkauf`);
    await b.getByRole("heading", { name: "Einkauf", level: 1 }).waitFor();
    assert.equal(await b.getByText("Haferflocken").count(), 0, "vor Bestätigung nichts gespeichert");
    await b.goBack();
    await b.getByRole("button", { name: "Übernehmen" }).click();
    await b.getByText("Einkaufsliste: übernommen").waitFor();
    await b.getByText("Übernommen", { exact: true }).waitFor();
    await b.goto(`${BASE}/einkauf`);
    await b.getByText("Haferflocken").first().waitFor();
    await b.goBack();
  });

  await step("Assistent: Terminvorschlag verwerfen", async () => {
    if (!aiConfigured) return;
    await b.getByLabel("Frage an den Assistenten").fill("Trag Kinderarzt für Mia übermorgen 15 Uhr ein");
    await b.getByRole("button", { name: "Senden" }).click();
    await b.getByText(/Kinderarzt Mia · .*15:00–16:00 Uhr · Mia/).waitFor();
    await b.getByRole("button", { name: "Verwerfen" }).click();
    await b.getByText("Verworfen", { exact: true }).waitFor();
    await shot(b, "39-assistent-desktop");
    await b.getByRole("button", { name: "Verlauf anzeigen" }).click();
    await b.getByRole("link", { name: /Was steht morgen an\?/ }).waitFor();
    await b.keyboard.press("Escape");
  });

  await step("Dokumente: Rechnung per KI auslesen (nur Vorschlag fürs Formular)", async () => {
    if (!aiConfigured) return;
    await b.goto(`${BASE}/dokumente`);
    await b.getByRole("button", { name: "Dokument", exact: true }).click();
    await b.getByLabel("Datei auswählen").setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: pdf });
    await b.getByRole("button", { name: "Mit KI auslesen" }).click();
    await b.getByText("Vorschlag der KI eingetragen – bitte prüfen").waitFor();
    assert.equal(aiRequests.at(-1).body.messages[0].content[0].type, "document");
    assert.equal(await b.inputValue("#doc-title"), "Rechnung Kinderarzt");
    assert.equal(await b.inputValue("#doc-kind"), "invoice");
    assert.equal(await b.inputValue("#doc-amount"), "45,50");
    assert.equal(await b.inputValue("#doc-due"), berlin(14));
    await b.getByRole("button", { name: "Ablegen" }).click();
    await b.getByText("„Rechnung Kinderarzt“ abgelegt").waitFor();
  });

  await step("Dokumente, Kontakte und Fristen-Kachel auf dem iPhone", async () => {
    await a.goto(`${BASE}/`);
    await a.getByText("Fristen & Erinnerungen").first().waitFor();
    await a.getByText("in 10 Tagen").first().waitFor();
    await shot(a, "36-dashboard-fristen-iphone");
    await a.goto(`${BASE}/dokumente`);
    await a.getByText("Impfpass Mia").first().waitFor();
    await shot(a, "37-dokumente-iphone");
    await a.goto(`${BASE}/kontakte`);
    await a.getByText("Dr. Huber").waitFor();
    await shot(a, "38-kontakte-iphone");
  });

  await step("Assistent auf dem iPhone (Gespräche sind privat)", async () => {
    await a.goto(`${BASE}/assistent`);
    if (!aiConfigured) {
      await a.getByText("noch nicht eingerichtet").waitFor();
      return;
    }
    await a.getByRole("button", { name: "Verlauf anzeigen" }).click();
    await a.getByText("Noch keine Gespräche.").waitFor();
    await a.keyboard.press("Escape");
    await shot(a, "40-assistent-leer-iphone");
    await a.getByRole("button", { name: "Was steht morgen an?" }).click();
    await a.getByText(/Morgen steht an:/).waitFor();
    await shot(a, "41-assistent-iphone");
  });

  await step("Einstellungen: Mitteilungen übersichtlich, Auswahl bleibt gespeichert", async () => {
    await iphone.grantPermissions(["notifications"], { origin: BASE });
    await a.goto(`${BASE}/einstellungen`);
    await a.getByRole("navigation", { name: "Bereiche der Einstellungen" }).getByRole("link", { name: "Mitteilungen" }).click();
    await a.getByText("Worüber möchtest du informiert werden?").waitFor();
    // Standard: Termine und Müll an, Tagesüberblick aus
    assert.equal(await a.getByRole("switch", { name: "Anstehende Termine" }).getAttribute("aria-checked"), "true");
    assert.equal(await a.getByRole("switch", { name: "Müllabfuhr" }).getAttribute("aria-checked"), "true");
    const morning = a.getByRole("switch", { name: "Tagesüberblick" });
    assert.equal(await morning.getAttribute("aria-checked"), "false");
    // Server ist eingerichtet; der Testbrowser meldet Mitteilungen ggf. als blockiert
    await a.getByText(/Auf diesem Gerät aus|Wird geprüft/).first().waitFor();
    // Kein waagerechtes Scrollen auf dem iPhone
    assert.equal(await a.evaluate(() => window.innerWidth), 390);
    assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await morning.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await morning.click();
    await a.getByRole("combobox", { name: "Vorlaufzeit" }).selectOption("30");
    await a.waitForTimeout(1200); // automatisches Speichern
    await a.reload();
    assert.equal(await a.getByRole("switch", { name: "Tagesüberblick" }).getAttribute("aria-checked"), "true");
    assert.equal(await a.getByRole("combobox", { name: "Vorlaufzeit" }).inputValue(), "30");
    await a.locator("#mitteilungen").scrollIntoViewIfNeeded();
    await shot(a, "45-einstellungen-mitteilungen-iphone");
  });

  await step("Verbindungen: Google Kalender ist aus, Adresse wird geprüft", async () => {
    await a.goto(`${BASE}/einstellungen#verbindungen`);
    await a.getByText("Noch kein Kalender verbunden.").waitFor();
    await a.getByRole("button", { name: "Kalender verbinden" }).click();
    await a.fill("#sub-url", "http://unsicher.example/kalender.ics");
    await a.getByRole("button", { name: "Verbinden", exact: true }).click();
    await a.getByText("Bitte eine gültige https- oder webcal-Adresse eingeben.").waitFor();
    await shot(a, "46-kalender-verbinden-iphone");
    await a.keyboard.press("Escape");
  });

  const anon = await browser.newContext({ locale: "de-DE" });
  let displayUrl = "";

  await step("Kalender-Feed: geheime Abo-Adresse für Google/Apple/Alexa", async () => {
    await a.getByRole("button", { name: "Feed-Adresse erstellen" }).click();
    const url = await a.getByRole("textbox", { name: "Neuer geheimer Link" }).inputValue();
    assert.match(url, /\/api\/feed\/[A-Za-z0-9_-]{43}\.ics$/);
    await shot(a, "47-kalender-feed-iphone");
    await a.getByRole("button", { name: "Fertig" }).click();
    const res = await anon.request.get(url.replace(/^https?:\/\/[^/]+/, BASE));
    assert.equal(res.status(), 200);
    assert.match(res.headers()["content-type"], /text\/calendar/);
    const body = await res.text();
    assert.match(body, /^BEGIN:VCALENDAR/);
    assert.match(body, /BEGIN:VEVENT/);
    const wrong = await anon.request.get(`${BASE}/api/feed/${"x".repeat(43)}.ics`);
    assert.equal(wrong.status(), 404);
  });

  await step("Wanddisplay-Link erstellen", async () => {
    await a.fill("#share-display-name", "Küche");
    await a.getByRole("button", { name: "Display-Link erstellen" }).click();
    displayUrl = (await a.getByRole("textbox", { name: "Neuer geheimer Link" }).inputValue()).replace(/^https?:\/\/[^/]+/, BASE);
    assert.match(displayUrl, /\/wand\/[A-Za-z0-9_-]{43}$/);
    await a.getByRole("button", { name: "Fertig" }).click();
  });

  await step("Wanddisplay auf dem Fire-Tablet (ohne Anmeldung)", async () => {
    const fire = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
    const w = await fire.newPage();
    openPages.push(w);
    w.on("pageerror", (e) => errors.push(e.message));
    await w.goto(displayUrl);
    await w.getByRole("heading", { name: "Heute", exact: true }).waitFor();
    await w.getByRole("heading", { name: "Morgen", exact: true }).waitFor();
    await w.waitForFunction(() => /\d{2}:\d{2}/.test(document.body.innerText));
    const text = await w.locator("body").innerText();
    assert.doesNotMatch(text, /Finanzen|Haushaltsbuch|Budget|Kontostand|Dokumente/);
    await shot(w, "50-wanddisplay-fire-tablet");
    await fire.close();
  });

  await step("Wanddisplay auf dem iPad", async () => {
    const ipad = await browser.newContext({ ...devices["iPad (gen 7) landscape"], locale: "de-DE", timezoneId: "Europe/Berlin" });
    const w = await ipad.newPage();
    await w.goto(displayUrl);
    await w.getByRole("heading", { name: "Heute", exact: true }).waitFor();
    await w.waitForFunction(() => /\d{2}:\d{2}/.test(document.body.innerText));
    await shot(w, "51-wanddisplay-ipad");
    await ipad.close();
  });

  await step("Display-Link widerrufen → sofort ungültig", async () => {
    await a.reload();
    a.once("dialog", (d) => d.accept());
    await a.getByRole("listitem").filter({ hasText: "Küche" }).getByRole("button", { name: "Widerrufen" }).click();
    await a.getByText("Link widerrufen").waitFor();
    const w = await anon.newPage();
    await w.goto(displayUrl);
    await w.getByRole("heading", { name: "Link ungültig" }).waitFor();
    await w.close();
  });

  await step("Mitteilungsdienst nur mit Geheimnis aufrufbar", async () => {
    const denied = await anon.request.get(`${BASE}/api/cron/notifications`);
    assert.equal(denied.status(), 401);
    const ok = await anon.request.get(`${BASE}/api/cron/notifications`, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
    const json = await ok.json();
    assert.equal(ok.status(), 200, JSON.stringify(json));
    assert.equal(json.ok, true);
    await anon.close();
  });

  await step("Installierbare App: Manifest und Service Worker", async () => {
    const manifest = await a.request.get(`${BASE}/manifest.webmanifest`);
    assert.equal(manifest.status(), 200);
    const m = await manifest.json();
    assert.equal(m.display, "standalone");
    assert.ok(m.icons.some((i) => i.purpose === "maskable"));
    const sw = await a.request.get(`${BASE}/sw.js`);
    assert.match(await sw.text(), /addEventListener\("push"/);
    assert.equal((await a.request.get(`${BASE}/icons/icon-192.png`)).status(), 200);
  });

  await step("Dunkelmodus", async () => {
    const dark = await browser.newContext({ ...devices["iPhone 14"], colorScheme: "dark", locale: "de-DE", storageState: await iphone.storageState() });
    const d = await dark.newPage();
    await d.goto(`${BASE}/`);
    await d.getByRole("heading", { name: /Anna/ }).waitFor();
    assert.equal(await d.evaluate(() => document.documentElement.classList.contains("dark")), true);
    await shot(d, "08-dashboard-dark-iphone");
    await dark.close();
  });

  await step("Keine Laufzeitfehler im Browser", async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  for (const r of results) console.log(r.join("  "));
  await browser.close();
  aiMock.close();
}
