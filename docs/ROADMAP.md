# Roadmap & Status

Legende: ✅ fertig & getestet · 🟡 teilweise · ⏳ geplant · 🔌 externe Zugangsdaten nötig

## Phase 1 – Fundament ✅

| Modul | Status | Hinweise |
|---|---|---|
| Projektanalyse, Architektur, Datenbankplan | ✅ | `docs/ARCHITEKTUR.md`, `docs/DATENBANK.md` |
| Authentifizierung (Registrierung, Login, Passwort zurücksetzen, E-Mail-Bestätigung) | ✅ | Supabase Auth, Session-Erneuerung im Proxy |
| Familien anlegen / beitreten / wechseln / verlassen | ✅ | Mehrere Familien pro Person möglich |
| Familienmitglieder (mit/ohne Konto, Farbe, Geburtstag) | ✅ | Profilfotos folgen mit Storage in Phase 6 |
| Einladungen (Code + Link, Teilen-Dialog, Widerruf) | ✅ | |
| Rollen & Berechtigungen (Matrix + individuelle Freigaben) | ✅ | RLS-erzwungen, 34 pgTAP-Tests |
| Designsystem, Hell/Dunkel, Navigation (iPhone + Desktop) | ✅ | |
| Dashboard: Begrüßung, Datum, Wetter, Geburtstage, Familie, Einrichtung | ✅ | Kacheln sortier- und ausblendbar, je Person gespeichert |
| Wetter (Open-Meteo) inkl. Ortssuche | ✅ | Kein Schlüssel nötig; in der Entwicklungs-Sandbox war die API gesperrt, Parsing per Fixture getestet |
| Benachrichtigungen im Kopfbereich | ⏳ | Mit Erinnerungen in Phase 6 |
| Tages-/Wochenübersicht im Dashboard | ✅ | Kacheln „Nächste Termine“ und „Aufgaben heute“ (Phase 2) |

## Phase 2 – Kalender, Aufgaben, Haushalt ✅

| Funktion | Status | Hinweis |
|---|---|---|
| Kalender Tag/Woche/Monat, Personenfilter, Kategorien mit Farben | ✅ | Mobil: Monat + Tagesagenda, Wochenagenda |
| Wiederholungen (täglich … jährlich, n-ter Wochentag, Ende nach Anzahl/Datum) | ✅ | RFC-5545-Teilmenge, eigene Implementierung |
| Serien bearbeiten/löschen: „nur dieser Termin“ oder „ganze Serie“ | ✅ | Ausnahmen + Einzeländerungen |
| Terminkonflikte je Person | ✅ | Warnung mit „Trotzdem speichern“ |
| Bringen/Abholen, Erinnerungszeit, Kommentare | ✅ | Erinnerungen werden gespeichert, Push folgt in Phase 8 |
| Anhänge an Terminen | ⏳ | Mit Storage in Phase 6 |
| Feiertage je Bundesland (Standard Bayern, in Einstellungen änderbar) | ✅ | Lokal berechnet, regionale Feiertage markiert |
| Schulferien | ✅ 🔌 | OpenHolidays API (ohne Schlüssel); bei Ausfall dezenter Hinweis |
| iCal-Import (Datei oder Abo-Link), z. B. Müllkalender | ✅ | Erneuter Import aktualisiert ohne Duplikate |
| Folgeaufgaben aus Terminen (Prozess B) | ✅ | Regelbasierte Vorschläge, Nutzer bestätigt; KI ergänzt in Phase 7 |
| Aufgaben: Zuweisung, Fälligkeit, Wiederholung, Priorität, Punkte, Historie | ✅ | Kinder dürfen Aufgaben erledigen |
| Räume mit Aufgabenübersicht | ✅ | 8 Standardräume, frei änderbar |
| Müll-Tab mit Abfuhrterminen | ✅ | Daten aus Kalenderkategorie „Müllabfuhr“ |
| Wartungen/Geräte (`household_assets`) | ⏳ | Aufgabenart „Wartung“ vorhanden; Geräteverwaltung mit Dokumenten in Phase 6 |
| Belohnungen/Challenges | ⏳ | Punkte werden bereits gesammelt; Einlösen in Phase 6 |

## Phase 3 – Essen, Rezepte, Einkauf, Vorräte ⏳
## Phase 4 – Finanzen, Budgets, Statistiken ⏳
## Phase 5 – Urlaub, Ausflüge, Karten, Wetter ⏳ 🔌 (Karten-/Orts-API)
## Phase 6 – Dokumente, Organisation, Erinnerungen, Familiengedächtnis ⏳
## Phase 7 – KI-Assistent, Sprache, Dokumentenerkennung, Automatisierungen ⏳ 🔌 (`ANTHROPIC_API_KEY`)
## Phase 8 – Google-Kalender, PWA, Push, Wanddisplay, Smart Home ⏳ 🔌 (Google OAuth, VAPID)

## Qualitätssicherung je Phase

| Prüfung | Befehl | Stand Phase 2 |
|---|---|---|
| Typprüfung | `npm run typecheck` | ✅ |
| Lint | `npm run lint` | ✅ |
| Unit-Tests | `npm test` | ✅ 47 Tests |
| Datenbank/RLS | `npm run test:db` | ✅ 61 Tests |
| End-to-End (iPhone + Desktop, hell/dunkel) | `npm run test:e2e` | ✅ 25 Schritte |
| Produktions-Build | `npm run build` | ✅ |
