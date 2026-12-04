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
| Benachrichtigungen im Kopfbereich | ⏳ | Erinnerungen stehen auf dem Dashboard; Push in Phase 8 |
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

## Phase 3 – Essen, Rezepte, Einkauf, Vorräte ✅

| Funktion | Status | Hinweis |
|---|---|---|
| Rezepte anlegen (Zutaten, Schritte, Zeiten, Schlagwörter, Notizen, Favoriten) | ✅ | Zutatenliste kann als Text eingefügt werden |
| Rezept-Import per Link | ✅ | Liest schema.org-Rezeptdaten (z. B. Chefkoch); Ergebnis wird vor dem Speichern geprüft; SSRF-Schutz |
| Portionen umrechnen | ✅ | |
| Wochen-Essensplan (Frühstück, Mittag, Abend, Snack) | ✅ | Rezept oder freier Eintrag |
| Prozess A: Essensplan → Einkaufsliste (Vorrat wird abgezogen) | ✅ | Vorschau mit Auswahl, Grundzutaten abgewählt |
| Einkaufsliste mit Schnelleingabe („2 kg Kartoffeln“) | ✅ | Automatische Warengruppe, wird pro Artikel gelernt; gleiche Artikel werden zusammengeführt |
| Märkte (Lidl, Aldi, Penny, Kaufland …) | ✅ | Artikel ohne Markt = „überall“; Filter pro Markt |
| Gemeinsames Einkaufen | 🟡 | Liste aktualisiert sich alle 20 s und beim Zurückkehren in die App; Echtzeit folgt in Phase 8 |
| Einkauf abschließen → Vorrat | ✅ | Mengen werden addiert, Lagerort automatisch |
| Vorrat: Mengen, Lagerort, MHD-Warnung, Mindestmenge → Nachkaufen | ✅ | |
| Gekocht → Zutaten vom Vorrat abziehen | ✅ | Optional, mit Bestätigung |
| „Was kann ich mit dem Vorrat kochen?“ | ✅ | Rezeptfilter nach vorhandenen Zutaten |
| Ernährungsvorlieben/Allergien | ⏳ | Laut Rückmeldung aktuell nicht benötigt |
| Nährwerte, Preise | ⏳ | Keine verlässliche Datenquelle ohne externen Dienst – nicht erfunden |

## Phase 4 – Finanzen, Budgets, Statistiken ✅

| Funktion | Status | Hinweis |
|---|---|---|
| Haushaltsbuch: Ausgaben/Einnahmen erfassen, bearbeiten, suchen, filtern | ✅ | Pro Monat, mit Kategorie, Empfänger, Familienmitglied |
| Standardkategorien (Lebensmittel, Drogerie, Wohnen, Energie, Mobilität …) | ✅ | Werden für jede Familie angelegt |
| Monatsbudget je Kategorie (vor allem Lebensmittel) | ✅ | Ampel mit Symbol + Text, Markierung „Monatsfortschritt“; Dashboard-Kachel |
| Prozess Einkauf → Finanzen | ✅ | Beim Abschließen des Einkaufs optional Bon-Summe erfassen → Ausgabe „Lebensmittel“ |
| Fixkosten & Verträge (monatlich … jährlich) | ✅ | Fällige Zahlungen werden nur per Klick gebucht, ohne Duplikate |
| Kündigungsfristen-Warnung | ✅ | Warnung 45 bzw. 14 Tage vor Ablauf der Frist (Übersicht + Liste) |
| Sparziele mit Ein-/Auszahlung und „pro Monat nötig“ | ✅ | |
| Auswertung: Einnahmen/Ausgaben/Saldo, Ausgaben nach Kategorie, 6-Monats-Verlauf | ✅ | Diagrammfarben auf Farbfehlsichtigkeit geprüft; Tabellenansicht |
| CSV-Import aus dem Online-Banking (optional) | ✅ | Keine Bankverbindung; Spalten automatisch erkannt, Kategorien vorgeschlagen, alles vor dem Import prüfbar; Duplikate werden erkannt |
| Rechte | ✅ | Kinder und Betreuung sehen standardmäßig keine Finanzen (DB-seitig per RLS) |
| Taschengeld | ⏳ | Laut Rückmeldung später (Kinder noch zu klein) |
| Bankanbindung (PSD2/FinTS) | ⏳ 🔌 | Bewusst nicht umgesetzt – keine vorgetäuschte Bankverbindung |

## Phase 5 – Ausflüge, Orte, Packlisten, Wetter ✅

| Funktion | Status | Hinweis |
|---|---|---|
| Lieblingsorte in der Umgebung (Art, drinnen/draußen, Adresse, Anfahrt, ab Alter, Preise, Öffnungszeiten, Notizen, Favorit) | ✅ | Anfahrt, Preise und Öffnungszeiten sind eigene Angaben – nichts wird erfunden |
| Google Maps: Ort anzeigen und Route starten | ✅ | Reiner Link (kein API-Schlüssel, keine Datenübertragung durch die App) |
| Ausflug planen (Datum, Uhrzeit, wer kommt mit) oder als Idee merken | ✅ | |
| Prozess C: Ausflug → Familienkalender | ✅ | Optional; Änderungen/Löschen werden übernommen |
| Packliste je Ausflug mit Vorlagen | ✅ | 4 Startvorlagen (Tagesausflug, Mit Kleinkind, Schwimmbad, Wandern), frei änderbar; „automatisch übernehmen“ |
| Wetter-Check für die nächsten 7 Tage | ✅ | Vorhersage am Wohnort (Open-Meteo); passende Orte je nach Wetter (drinnen/draußen) |
| Erlebt: Bewertung, Erinnerung | ✅ | |
| Prozess D: Ausflugskosten → Haushaltsbuch | ✅ | Optional, Kategorie „Freizeit & Ausflüge“ |
| Dashboard-Kachel „Familienaktivitäten“ | ✅ | |
| Karte mit Entfernungen/Fahrzeiten, Ortssuche | ⏳ 🔌 | Laut Rückmeldung nicht gewünscht (Variante „nur Link zu Google Maps“) |
| Mehrtägige Urlaube (Unterkunft, Buchungen, Reisebudget) | ⏳ | Schwerpunkt aktuell Tagesausflüge |

## Phase 6 – Dokumente, Kontakte, Erinnerungen ✅

| Funktion | Status | Hinweis |
|---|---|---|
| Dokumentenablage: Verträge, Impfpässe, Rechnungen (+ Versicherung, Arzt, Ausweis, Schule, Garantie) | ✅ | PDF oder Foto bis 20 MB, privater Speicher, nur über 60-Sekunden-Links abrufbar |
| Fälligkeiten: Rechnung zahlbar bis, nächste Impfung, Ausweis läuft ab, Garantie endet | ✅ | Erinnerung 14 Tage vorher (Ausweise 90 Tage) |
| Rechnung → Haushaltsbuch (Prozess E) | ✅ | Bucht die Ausgabe und markiert die Rechnung als bezahlt |
| Vertrag ↔ Fixkosten verknüpfen | ✅ | Kündigungsfristen bleiben unter Finanzen → Fixkosten |
| Freigabe einzelner Dokumente/Kontakte für Betreuungspersonen | ✅ | Kinder sehen keine Dokumente; Betreuung nur Freigegebenes (auch auf Speicherebene) |
| Zentrale Kontakte (Ärzte, Kita, Familie, Babysitter …) mit Anruf-/Mail-/Maps-Links | ✅ | Notrufnummern fest hinterlegt (112, 110, 116117, Giftnotruf München) |
| Dashboard-Kachel „Fristen & Erinnerungen“ | ✅ | |
| Familiengedächtnis / Fototagebuch | ⏳ | Laut Rückmeldung nicht gewünscht |
| Belohnungen & Punkte einlösen | ⏳ | Laut Rückmeldung später |
| Anhänge an Terminen, Geräte/Wartungen, Profilfotos | ⏳ | Storage ist jetzt vorhanden; bei Bedarf nachrüstbar |
| Dokumentenerkennung (Text aus PDF/Foto lesen) | ⏳ 🔌 | Phase 7 mit KI |

## Phase 7 – KI-Assistent, Sprache, Dokumentenerkennung ✅ 🔌 (`ANTHROPIC_API_KEY`)

| Funktion | Status | Hinweis |
|---|---|---|
| Fragen zur Familie (Termine, Aufgaben, Essen, Einkauf, Finanzen, Dokumente, Ausflüge, Kontakte, Wetter) | ✅ | Liest nur über Werkzeuge mit den Rechten der fragenden Person (RLS); erfindet nichts |
| Einträge vorschlagen: Termin, Aufgabe, Einkaufsartikel, Essensplan, Ausgabe | ✅ | Nichts wird ohne „Übernehmen“ gespeichert; Ausführung über die normalen, geprüften Aktionen; Überschneidungen werden genannt |
| Dokumente auslesen (PDF/Foto → Titel, Art, Betrag, Fälligkeit) | ✅ | Nur Vorschlag fürs Formular; HEIC nicht unterstützt |
| Spracheingabe | ✅ | Über die Spracherkennung des Browsers, sofern verfügbar |
| Alle Rollen | ✅ | Kinder mit kindgerechten Regeln; jede Person sieht nur eigene Gespräche |
| Kostenschutz | ✅ | Tageslimit je Familie (Einstellungen) |
| Ohne Schlüssel | ✅ | Klarer Hinweis statt totem Knopf |
| Automatisierungen (z. B. Wochenplan-Vorschlag jeden Sonntag) | ⏳ | Später; Push ist mit Phase 8 vorhanden |
| Antworten live mitschreiben (Streaming) | ⏳ | Aktuell erscheint die Antwort vollständig nach kurzer Wartezeit |

## Phase 8 – Google-Kalender, PWA, Push, Wanddisplay, Alexa ✅ 🔌 (VAPID, `CRON_SECRET`, `SUPABASE_SECRET_KEY`)

| Funktion | Status | Hinweis |
|---|---|---|
| Google Kalender (oder anderen iCal-Kalender) einbinden | ✅ | Standardmäßig aus; Einstellungen → Verbindungen. Über die geheime iCal-Adresse, kein Google-Login nötig. Abgleich alle ~3 h beim Öffnen des Kalenders oder per Knopf; geänderte/abgesagte Einzeltermine werden berücksichtigt |
| Familienkalender in Google/Apple/Outlook anzeigen (Kalender-Feed) | ✅ | Geheime, widerrufbare Abo-Adresse (nur lesend). Termine aus eingebundenen Fremdkalendern werden nicht zurückgespiegelt |
| Zwei-Wege-Synchronisation mit Google (in der App ändern → Google) | ⏳ | Bräuchte Google-OAuth-App mit Prüfung durch Google; bewusst nicht umgesetzt |
| Installierbare App (PWA) | ✅ | Manifest, App-Symbole, Service Worker (ohne Offline-Cache, Daten sind immer aktuell) |
| Push-Mitteilungen | ✅ 🔌 | Je Person einstellbar: Termine (Vorlaufzeit, nur eigene), Müllabfuhr am Vorabend, Tagesüberblick, Geburtstage, Fristen aus Dokumenten, Einkaufsliste. Rechte werden beachtet (Kinder: keine Fristen). Testnachricht-Knopf. iPhone/iPad: ab iOS 16.4 nach „Zum Home-Bildschirm“ |
| Wanddisplay | ✅ | `/wand/<geheimer Link>`: Uhr, Wetter, Heute/Morgen, Müll, Essen, Aufgaben, Einkauf, Geburtstage; dunkel, bleibt an (Wake Lock), lädt alle 5 Min. neu. Ohne Finanzen, Dokumente, Kontakte, Notizen. Für Fire-Tablet und iPad getestet |
| Alexa | ✅ | Ohne eigenen Skill: Kalender-Feed in Google hinzufügen, Google mit Alexa verbinden; Echo Show kann das Wanddisplay im Silk-Browser zeigen |
| Eigener Alexa-Skill (z. B. „Alexa, setz Milch auf die Einkaufsliste“) | ⏳ | Bräuchte Amazon-Entwicklerkonto und Kontoverknüpfung; bei Bedarf später |

## Qualitätssicherung je Phase

| Prüfung | Befehl | Stand Phase 8 |
|---|---|---|
| Typprüfung | `npm run typecheck` | ✅ |
| Lint | `npm run lint` | ✅ |
| Unit-Tests | `npm test` | ✅ 202 Tests |
| Datenbank/RLS | `npm run test:db` | ✅ 213 Tests |
| End-to-End (iPhone + Desktop, hell/dunkel) | `npm run test:e2e` | ✅ 65 Schritte (KI gegen lokale Test-Attrappe; Wanddisplay auf Fire-Tablet und iPad) |
| Produktions-Build | `npm run build` | ✅ |
