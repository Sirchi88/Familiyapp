/**
 * End-to-End-Smoke-Test der Kernabläufe aus Phase 1.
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
    await a.getByRole("button", { name: "Kalender" }).click();
    await a.getByText("Kalender wird in Phase 2 umgesetzt.").waitFor();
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
