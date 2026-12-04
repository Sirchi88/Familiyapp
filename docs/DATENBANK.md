# Datenbankplan

Alle fachlichen Tabellen tragen `family_id` (FK → `families`, `on delete cascade`), haben RLS
aktiviert und Indizes auf `family_id` sowie auf häufig gefilterten Spalten (Datum, Status).
Zeitpunkte sind `timestamptz`, reine Kalendertage `date`. Geldbeträge werden als
`bigint` in Cent gespeichert (keine Rundungsfehler).

## Umgesetzt (Phase 1) – `supabase/migrations/20261203120000_core_family.sql`

| Tabelle | Zweck |
|---|---|
| `profiles` | 1:1 zu `auth.users`, Anzeigename, aktive Familie. Wird per Trigger angelegt. |
| `families` | Familie mit Zeitzone, Sprache, Wohnort (Koordinaten für Wetter/Entfernungen). |
| `family_members` | Mitglieder mit oder ohne Konto (Kleinkinder), Rolle, Farbe, Geburtstag. |
| `family_role_permissions` | Pro Familie konfigurierbare Rollenmatrix (Roles/Permissions). |
| `member_permission_overrides` | Individuelle Freigaben je Person und Modul. |
| `family_invitations` | Einladungscodes (10 Hex-Zeichen, 14 Tage gültig, einmalig, optional an bestehendes Mitglied gebunden). |
| `dashboard_layouts` | Persönliche Kachel-Reihenfolge/-Sichtbarkeit je Nutzer und Familie. |

Funktionen: `create_family`, `accept_invitation`, `leave_family`, `module_access`,
`has_module_access`, `my_permissions`, `is_family_member`, `is_family_admin`.
Trigger `guard_family_member_changes` schützt Rollen, Kontoverknüpfungen und den letzten Admin.

## Umgesetzt (Phase 2) – `supabase/migrations/20261204090000_calendar_household.sql`

| Tabelle | Zweck |
|---|---|
| `families.state_code` | Bundesland (Standard `BY`) für Feiertage/Schulferien. |
| `calendar_categories` | Kategorien je Familie (Familie, Arbeit, Schule, Gesundheit, Freizeit, Geburtstage, Urlaub, Müllabfuhr). |
| `calendar_events` | Termine; Serien per `recurrence_rule` (RRULE), `recurrence_exceptions` (gelöschte Tage), Einzeländerungen als eigene Zeile mit `recurrence_parent_id` + `recurrence_date`. Ganztägig: Start 00:00 lokal, Ende exklusiv. Import-Quelle + `external_uid` (eindeutig). |
| `calendar_event_members` | Beteiligte Personen. |
| `calendar_event_comments` | Kommentare (Leserecht genügt, nur als man selbst). |
| `rooms` | Räume mit Symbol und Notizen. |
| `tasks` | Aufgaben (Art, Priorität, Status, Raum, Fälligkeit, Wiederholung, Punkte, `source_event_id` → Folgeaufgabe). |
| `task_assignments` | Zuständige Personen. |
| `task_completions` | Erledigungs-Historie inkl. Punkte. |

Funktionen: `complete_task` (protokolliert, rückt Wiederholungen vor), `reopen_task`, `seed_family_defaults`.
Trigger `assert_same_family` verhindert Verknüpfungen über Familiengrenzen hinweg.
RLS: Kalender-Tabellen über Modul `calendar`, Haushalt über Modul `household`.

## Umgesetzt (Phase 3) – `supabase/migrations/20261205090000_meals_shopping.sql`

| Tabelle | Zweck |
|---|---|
| `stores` | Märkte der Familie (frei anlegbar). |
| `products` | Verbindet Rezeptzutat ↔ Einkaufsartikel ↔ Vorrat; merkt sich Warengruppe und Einheit. |
| `recipes`, `recipe_ingredients` | Rezepte; Mengen normalisiert (kg → g, l → ml). |
| `meal_plan_entries` | Essensplan (Datum, Mahlzeit, Rezept oder freier Titel, Portionen, gekocht). |
| `shopping_items` | Einkaufsliste mit Warengruppe, Markt, Herkunft (Rezept/Plan), abgehakt von. |
| `pantry_items` | Vorrat mit Lagerort, Menge, Mindestmenge, Mindesthaltbarkeit. |

Funktionen: `finish_shopping` (Abgehaktes → Vorrat), `cook_meal` (Vorrat verringern), `pantry_add`.
Trigger `assert_same_family_meals` verhindert familienübergreifende Verknüpfungen.
RLS: Rezepte/Essensplan über Modul `meals`; Einkauf, Märkte, Vorrat über `shopping`; Produkte über beide.

## Umgesetzt (Phase 4) – `supabase/migrations/20261206090000_finance.sql`

| Tabelle | Zweck |
|---|---|
| `finance_categories` | Kategorien für Ausgaben/Einnahmen; Standardkategorien werden je Familie angelegt (`key` z. B. `groceries`). |
| `transactions` | Buchungen (Datum, Art, Betrag > 0, Kategorie, Mitglied, Markt, Quelle `manual`/`csv`/`recurring`/`shopping`). `import_hash` verhindert doppelte Importe/Buchungen. |
| `budgets` | Monatsbudget je Kategorie (eins pro Kategorie). |
| `recurring_payments` | Fixkosten und Verträge inkl. Rhythmus, nächster Fälligkeit, Vertragsende, Kündigungsfrist. |
| `savings_goals` | Sparziele mit Ziel- und Sparbetrag. |

Funktion `book_recurring` bucht fällige Fixkosten (nur mit Schreibrecht, idempotent).
Trigger `assert_same_family_finance` verhindert familienübergreifende Verknüpfungen.
RLS: alle Tabellen über Modul `finance` (Kinder/Betreuung standardmäßig ohne Zugriff).

## Umgesetzt (Phase 5) – `supabase/migrations/20261207090000_outings.sql`

| Tabelle | Zweck |
|---|---|
| `places` | Ausflugsziele der Familie (Art, drinnen/draußen, Adresse, eigene Angaben zu Anfahrt/Preisen/Öffnungszeiten, Favorit). |
| `outings` | Ausflüge: Idee → geplant → erlebt/abgesagt; Teilnehmende, Bewertung, Erinnerung; Verweis auf Kalendertermin und Buchung. |
| `packing_templates`, `packing_template_items` | Packlisten-Vorlagen (Startvorlagen je Familie, `auto_apply`). |
| `packing_items` | Packliste je Ausflug (eingepackt ja/nein). |

Funktion `apply_packing_template` übernimmt eine Vorlage ohne Duplikate.
Trigger `assert_same_family_outings` verhindert familienübergreifende Verknüpfungen (Ort, Termin, Buchung, Teilnehmende).
RLS: alles über Modul `trips` (Kinder lesend, Betreuung standardmäßig ohne Zugriff).

## Umgesetzt (Phase 6) – `supabase/migrations/20261208090000_documents_contacts.sql`

| Tabelle | Zweck |
|---|---|
| `documents` | Dokumente (Art, Person, Aussteller, Datum, Fälligkeit, Betrag/bezahlt, Verweis auf Fixkosten und Buchung, Freigabe für Betreuung, Dateimetadaten). |
| `contacts` | Wichtige Kontakte (Art, Funktion, Telefon/Handy/E-Mail/Adresse/Webseite, Person, wichtig, Freigabe für Betreuung). |
| Storage-Bucket `documents` | Privat, max. 20 MB, nur PDF/JPG/PNG/WebP/HEIC; Pfad `<family_id>/<uuid>/<datei>`. |

Constraint `documents_file_in_family`: Dateipfad muss im Ordner der eigenen Familie liegen.
Trigger `assert_same_family_documents` verhindert familienübergreifende Verknüpfungen.
RLS: Dokumente über Modul `documents` (Kinder und Betreuung standardmäßig ohne Zugriff), Betreuung zusätzlich
lesend für `share_with_caregivers`. Kontakte lesen mit Modul `family` (Betreuung nur freigegebene), ändern mit
Schreibrecht `family`. Storage-Policies spiegeln dieselben Regeln (`storage_family_id`, `is_family_caregiver`).

## Umgesetzt (Phase 7) – `supabase/migrations/20261209090000_ai_assistant.sql`

| Tabelle | Zweck |
|---|---|
| `ai_conversations` | Gespräche je Person (privat – auch Eltern sehen Gespräche der Kinder nicht). |
| `ai_messages` | Sichtbare Fragen und Antworten (keine Werkzeug-Rohdaten), Token-Zählung. |
| `ai_actions` | Vorschläge des Assistenten (Termin, Aufgabe, Einkauf, Essen, Ausgabe) mit Status offen/übernommen/verworfen/fehlgeschlagen. |
| `families.ai_daily_limit` | Tageslimit an KI-Fragen je Familie (Standard 60). |

Funktion `ai_requests_today` zählt die Fragen des Tages in der Zeitzone der Familie.
`default_access` gibt Kindern und Betreuung jetzt Lesezugriff auf das Modul `ai` (bestehende Familien wurden angepasst).
RLS: nur die eigene Person und nur mit Modulrecht `ai`. Trigger `assert_ai_consistency` verhindert fremde Verknüpfungen.

## Umgesetzt (Phase 8) – `supabase/migrations/20261210090000_connections_push_display.sql`

| Tabelle | Zweck |
|---|---|
| `calendar_subscriptions` | Eingebundene Fremdkalender (z. B. Google über die geheime iCal-Adresse). Nur mit Schreibrecht im Kalender sichtbar – die Adresse wird nie an den Browser gegeben. |
| `calendar_events.subscription_id` | Termine eines Abos; werden beim Abgleich aktualisiert/entfernt und mit dem Abo gelöscht (ON DELETE CASCADE). |
| `share_links` | Geheime Links für Kalender-Feed und Wanddisplay. Gespeichert wird nur der SHA-256-Hash des Tokens; widerrufbar; nur Administratoren. |
| `push_subscriptions` | Geräte für Push-Mitteilungen (nur die eigene Person). |
| `notification_prefs` | Mitteilungs-Einstellungen je Person. |
| `notification_log` | Bereits versendete Mitteilungen (gegen Doppelungen); ohne RLS-Richtlinien, nur der Server schreibt. |

Öffentliche Funktionen (ohne Anmeldung, nur mit gültigem Token): `display_data` (bewusst ohne Finanzen,
Dokumente, Kontakte und Termin-Notizen) und `calendar_feed_data`. Die internen Hilfsfunktionen
`share_link_family` und `family_event_records` sind für `anon`/`authenticated` gesperrt.
Der Mitteilungsdienst (`/api/cron/notifications`) arbeitet mit dem geheimen Server-Schlüssel und
prüft die Modulrechte jeder Person selbst.

## Geplant

| Phase | Tabellen |
|---|---|
| später (aus Phase 2 verschoben) | `calendar_event_attachments`, `household_assets`, `maintenance_records` |
| später | `trips`, `trip_bookings` (mehrtägige Urlaube) |
| später | `challenges`, `rewards`, `reward_redemptions`, `points_ledger` (Belohnungen), `notifications` |
| später | `calendar_integrations` (nur falls Zwei-Wege-Sync mit Google-OAuth gewünscht) |

### Verknüpfungen zwischen Modulen (Prozesse A–E)

- `meals.recipe_id → recipes`, `recipe_ingredients.product_id → products`,
  `shopping_items.source_meal_id`, `pantry_items.product_id` → Prozess A (Essen → Einkauf → Vorrat).
- `tasks.source_event_id → calendar_events` → Prozess B (Folgeaufgaben).
- `outings.calendar_event_id`, `outings.transaction_id`, `packing_items.outing_id` → Prozesse C/D.
- `transactions.category_id`, `budgets`, `recurring_payments`, `transactions.store_id` (Einkauf → Ausgabe) → Prozess E.
- `documents.transaction_id` (Rechnung → Ausgabe), `documents.recurring_id` (Vertrag ↔ Fixkosten).
