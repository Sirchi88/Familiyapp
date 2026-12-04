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
ANTHROPIC_API_KEY=sk-ant-test-e2e ANTHROPIC_BASE_URL=http://127.0.0.1:4010 npm start &
npm run test:e2e                    # Playwright; startet die Attrappe auf Port 4010 selbst
```

Ohne diese beiden Variablen prüft der End-to-End-Test beim Assistenten nur den Hinweis „noch nicht eingerichtet“.

Nach Schemaänderungen: neue Datei in `supabase/migrations/`, dann `npm run db:reset` und
`npm run db:types`.

## Produktion (Supabase Cloud + z. B. Vercel)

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
| Rezeptseiten (z. B. Chefkoch) | Rezept-Import per Link | keine; nur öffentliche https-Adressen, DNS-Prüfung gegen interne Ziele | aktiv |
| CSV-Datei aus dem Online-Banking | Optionaler Umsatzimport | keine; Datei wird im Browser gelesen, es gibt keine Bankverbindung | optional |
| Google Maps (nur Links) | Ort anzeigen, Route starten | keine – es wird nur ein Link geöffnet, keine API | aktiv |
| Anthropic Claude | KI-Assistent, Dokumente auslesen | `ANTHROPIC_API_KEY` (nur serverseitig) | aktiv, sobald Schlüssel hinterlegt |
| Spracherkennung des Browsers | Spracheingabe im Assistenten | keine – läuft über den Browser (z. B. Apple/Google) | aktiv, wenn vom Browser unterstützt |
| Google Calendar API | Kalender-Sync | OAuth-Client | Phase 8 |
