# Einrichtung

## Voraussetzungen
Node.js ≥ 20, Docker (für die lokale Supabase).

## Lokal entwickeln

```bash
npm install
npm run db:start          # startet lokale Supabase und spielt alle Migrationen ein
cp .env.example .env.local
# Werte aus `npx supabase status` eintragen: API_URL und PUBLISHABLE_KEY
npm run dev               # http://localhost:3000
```

E-Mails (Bestätigung, Passwort) landen lokal im Postfach-Viewer (Inbucket, Port 54324).

## Tests

```bash
npm run typecheck && npm run lint && npm test
npm run test:db                     # pgTAP gegen die lokale Datenbank
npm run build
# App mit der KI-Test-Attrappe starten (keine echten KI-Anfragen, keine Kosten)
# Für die Mitteilungs-Schritte zusätzlich Test-VAPID-Schlüssel (auch beim Build), CRON_SECRET und den
# lokalen Secret Key (`npx supabase status`) setzen:
# NEXT_PUBLIC_VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… CRON_SECRET=e2e-cron-secret-0123456789 SUPABASE_SECRET_KEY=…
ANTHROPIC_API_KEY=sk-ant-test-e2e ANTHROPIC_BASE_URL=http://127.0.0.1:4010 npm start &
npm run test:e2e                    # Playwright; startet die Attrappe auf Port 4010 selbst
```

Ohne diese beiden Variablen prüft der End-to-End-Test beim Assistenten nur den Hinweis „noch nicht eingerichtet“.

Nach Schemaänderungen: neue Datei in `supabase/migrations/`, dann `npm run db:reset` und
`npm run db:types`.

## Produktion (Supabase Cloud + z. B. Vercel)

**Ausführliche Anleitung ohne Vorkenntnisse:** [ANLEITUNG.md](ANLEITUNG.md)

1. Projekt auf supabase.com anlegen (Region EU, z. B. Frankfurt).
2. Datenbank einrichten – **eine** der beiden Varianten:
   - Ohne Kommandozeile: Supabase Dashboard → SQL Editor → Inhalt jeder Datei aus
     `supabase/migrations/` **in der Reihenfolge der Dateinamen** einfügen und ausführen.
   - Mit Kommandozeile: `npx supabase link --project-ref <ref>` und `npx supabase db push`.
3. Auth → URL Configuration: Site URL = Produktions-URL, Redirect URL `https://<domain>/auth/callback`.
4. Umgebungsvariablen beim Hoster: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `NEXT_PUBLIC_SITE_URL`.
5. Dokumenten-Speicher: Der private Storage-Bucket `documents` wird von der Migration
   `20261208090000_documents_contacts.sql` angelegt – nichts von Hand einrichten.
   Im kostenlosen Supabase-Plan steht 1 GB Dateispeicher zur Verfügung.
6. Für echten E-Mail-Versand einen SMTP-Dienst in Supabase hinterlegen.

Secrets (KI, Google, Push) gehören ausschließlich in serverseitige Variablen ohne `NEXT_PUBLIC_`.

### KI-Assistent einrichten (🔌 Anthropic)

1. Auf **console.anthropic.com** ein Konto anlegen, Zahlungsmethode hinterlegen und unter
   *Settings → Limits* ein monatliches Ausgabenlimit setzen (z. B. 10 €).
2. Unter *API Keys* einen Schlüssel erstellen.
3. Beim Hoster (z. B. Vercel → Project → Settings → Environment Variables) als
   `ANTHROPIC_API_KEY` eintragen – **ohne** `NEXT_PUBLIC_`, nicht ins Repository, nicht in Chats.
4. Neu deployen. Der Menüpunkt „Assistent“ ist danach nutzbar; ohne Schlüssel zeigt er einen Hinweis.

Modell: Claude Opus 5.5 (`claude-opus-5-5`), mit automatischem Ausweichen auf ein anderes Modell,
falls eine Anfrage abgelehnt wird. Kostenschutz: Tageslimit je Familie (Standard 60 Fragen,
änderbar unter Einstellungen → Familie; 0 schaltet den Assistenten ab).

### Push-Mitteilungen einrichten (🔌 Web Push)

1. Schlüsselpaar erzeugen (einmalig, am eigenen Rechner): `npx web-push generate-vapid-keys`
2. Beim Hoster eintragen:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Public Key (darf öffentlich sein)
   - `VAPID_PRIVATE_KEY` = Private Key (**geheim**, ohne `NEXT_PUBLIC_`)
   - `SUPABASE_SECRET_KEY` = Supabase → Project Settings → API Keys → *Secret key* (**geheim**)
   - `CRON_SECRET` = lange Zufallszeichenfolge, z. B. `openssl rand -hex 32` (**geheim**)
3. Neu deployen (der öffentliche Schlüssel wird beim Build eingebaut).
4. Zeitgeber einrichten, der **alle 15 Minuten** `https://<domain>/api/cron/notifications` aufruft,
   mit Kopfzeile `Authorization: Bearer <CRON_SECRET>`. Kostenlos z. B. mit **cron-job.org**
   (Job anlegen → URL → Erweitert → Header hinzufügen). Vercel-Cron im kostenlosen Plan läuft nur
   täglich und reicht deshalb nicht.
5. In der App: Einstellungen → Mitteilungen → „Aktivieren“ und „Test senden“.
   iPhone/iPad: Die App zuerst über Safari → Teilen → „Zum Home-Bildschirm“ hinzufügen und von dort öffnen.

Ohne diese Variablen zeigt die App einen Hinweis; die Auswahl in den Einstellungen wird trotzdem gespeichert.

### Google Kalender, Kalender-Feed, Wanddisplay, Alexa

Alles unter **Einstellungen → Verbindungen**, standardmäßig ausgeschaltet, keine zusätzlichen Schlüssel nötig:

- **Google Kalender einbinden:** In Google Kalender → Einstellungen des Kalenders → „Privatadresse im
  iCal-Format“ kopieren und einfügen. Die Adresse wird nur serverseitig genutzt.
- **Familienkalender in Google/Apple:** „Feed-Adresse erstellen“, in Google unter „Weitere Kalender → Per URL“
  hinzufügen. Der Link wird nur einmal angezeigt und kann jederzeit widerrufen werden.
- **Wanddisplay:** „Display-Link erstellen“ und auf dem Tablet öffnen (Fire: Silk-Browser oder Fully Kiosk
  Browser; iPad: Safari → „Zum Home-Bildschirm“, Automatische Sperre „Nie“, optional Geführter Zugriff).
- **Alexa:** Feed-Adresse in Google hinzufügen, dann Alexa-App → Einstellungen → Kalender → Google verbinden.

## Müllkalender (z. B. Landkreis Unterallgäu)

Die App erfindet keine Abfuhrtermine. Den Abfuhrkalender für eure Straße auf der Website der
Abfallwirtschaft des Landkreises als iCal/ICS exportieren (Datei oder Abo-Link `webcal://…`) und unter
**Haushalt → Müll → Importieren** (oder Kalender → Import) einlesen. Importierte Termine landen in der
Kategorie „Müllabfuhr“. Ein erneuter Import aktualisiert die Termine ohne Duplikate.

## Externe Dienste

| Dienst | Zweck | Zugangsdaten | Status |
|---|---|---|---|
| Supabase | Auth, Datenbank, Storage, Realtime | URL + Publishable Key | aktiv |
| Open-Meteo | Wetter, Ortssuche | keine (nicht-kommerziell); kommerziell: API-Plan | aktiv |
| OpenHolidays API | Schulferien je Bundesland | keine | aktiv |
| iCal-Abos (z. B. Abfallwirtschaft) | Termine importieren | keine (nur https) | aktiv |
| Google Kalender (geheime iCal-Adresse) | Termine einbinden | keine; Adresse wird nur serverseitig gespeichert | optional, standardmäßig aus |
| Web Push (Browser-Push-Dienste) | Mitteilungen | VAPID-Schlüssel, `CRON_SECRET`, `SUPABASE_SECRET_KEY` | optional 🔌 |
| Zeitgeber (z. B. cron-job.org) | Mitteilungsdienst alle 15 Min. aufrufen | `CRON_SECRET` als Kopfzeile | optional 🔌 |
| Rezeptseiten (z. B. Chefkoch) | Rezept-Import per Link | keine; nur öffentliche https-Adressen, DNS-Prüfung gegen interne Ziele | aktiv |
| CSV-Datei aus dem Online-Banking | Optionaler Umsatzimport | keine; Datei wird im Browser gelesen, es gibt keine Bankverbindung | optional |
| Google Maps (nur Links) | Ort anzeigen, Route starten | keine – es wird nur ein Link geöffnet, keine API | aktiv |
| Anthropic Claude | KI-Assistent, Dokumente auslesen | `ANTHROPIC_API_KEY` (nur serverseitig) | aktiv, sobald Schlüssel hinterlegt |
| Spracherkennung des Browsers | Spracheingabe im Assistenten | keine – läuft über den Browser (z. B. Apple/Google) | aktiv, wenn vom Browser unterstützt |
| Google Calendar API | Kalender-Sync | OAuth-Client | Phase 8 |
