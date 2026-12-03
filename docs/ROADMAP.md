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
| Tages-/Wochen-/Monatsübersicht im Dashboard | ⏳ | Benötigt Kalender (Phase 2) |

## Phase 2 – Kalender, Aufgaben, Haushalt ⏳
Familienkalender (Tag/Woche/Monat, Wiederholungen, Konflikterkennung, Bring-/Abholplanung,
Kommentare/Anhänge, Folgeaufgaben), Aufgaben (Zuweisung, Wiederholung, Priorität, Historie),
Räume, Reinigungsintervalle, Müllkalender, Wartungen.

## Phase 3 – Essen, Rezepte, Einkauf, Vorräte ⏳
## Phase 4 – Finanzen, Budgets, Statistiken ⏳
## Phase 5 – Urlaub, Ausflüge, Karten, Wetter ⏳ 🔌 (Karten-/Orts-API)
## Phase 6 – Dokumente, Organisation, Erinnerungen, Familiengedächtnis ⏳
## Phase 7 – KI-Assistent, Sprache, Dokumentenerkennung, Automatisierungen ⏳ 🔌 (`ANTHROPIC_API_KEY`)
## Phase 8 – Google-Kalender, PWA, Push, Wanddisplay, Smart Home ⏳ 🔌 (Google OAuth, VAPID)

## Qualitätssicherung je Phase

| Prüfung | Befehl | Phase 1 |
|---|---|---|
| Typprüfung | `npm run typecheck` | ✅ |
| Lint | `npm run lint` | ✅ |
| Unit-Tests | `npm test` | ✅ 22 Tests |
| Datenbank/RLS | `npm run test:db` | ✅ 34 Tests |
| End-to-End (iPhone + Desktop, hell/dunkel) | `npm run test:e2e` | ✅ 15 Schritte |
| Produktions-Build | `npm run build` | ✅ |
