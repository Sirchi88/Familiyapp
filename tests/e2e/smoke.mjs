/**
 * End-to-End-Smoke-Test der Kernabläufe (Phase 1 + 2).
 * Voraussetzungen: lokale Supabase (npm run db:start) und laufende App (npm run dev/start).
 *   BASE_URL=http://localhost:3000 SCREENSHOT_DIR=./screenshots npm run test:e2e
 */
import { createRequire } from "node:module";
// Nutzt eine projektweite oder global installierte Playwright-Version
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SCREENSHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36);
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

const browser = await chromium.launch();
const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(["✓", name]);
  } catch (e) {
    results.push(["✗", name, e.message.split("\n")[0]]);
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
    await a.getByText("Folgt mit weiteren Modulen").waitFor();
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

  await step("Geplante Bereiche sind gekennzeichnet (kein toter Button)", async () => {
    await a.getByRole("button", { name: "Essen" }).click();
    await a.getByText("Essen wird in Phase 3 umgesetzt.").waitFor();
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
}
