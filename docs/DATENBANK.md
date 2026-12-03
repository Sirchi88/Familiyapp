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

## Geplant

| Phase | Tabellen |
|---|---|
| 2 | `calendar_categories`, `calendar_events` (RRULE + Ausnahmen), `calendar_event_members`, `calendar_event_comments`, `calendar_event_attachments`, `tasks`, `task_assignments`, `task_completions` (Historie), `rooms`, `household_assets`, `maintenance_records` |
| 3 | `recipes`, `recipe_ingredients`, `recipe_steps`, `meal_plans`, `meals`, `food_preferences`, `shopping_lists`, `shopping_items`, `pantry_items`, `products` (Normalisierung Zutat ↔ Einkauf ↔ Vorrat) |
| 4 | `financial_categories`, `budgets`, `transactions`, `recurring_expenses`, `contracts` (Kündigungsfristen), `savings_goals` |
| 5 | `trips`, `trip_destinations`, `trip_activities`, `trip_bookings`, `outings`, `saved_places`, `packing_lists`, `packing_items` |
| 6 | `documents` (Storage-Bucket, privat, signierte URLs), `contacts`, `family_notes`, `memories`, `photos`, `notifications`, `reminders`, `challenges`, `rewards`, `reward_redemptions`, `points_ledger` |
| 7 | `ai_conversations`, `ai_messages`, `ai_action_logs` |
| 8 | `calendar_integrations` (OAuth-Tokens verschlüsselt, nur serverseitig), `push_subscriptions`, `display_devices` (Wanddisplay-Token) |

### Verknüpfungen zwischen Modulen (Prozesse A–E)

- `meals.recipe_id → recipes`, `recipe_ingredients.product_id → products`,
  `shopping_items.source_meal_id`, `pantry_items.product_id` → Prozess A (Essen → Einkauf → Vorrat).
- `tasks.source_event_id → calendar_events` → Prozess B (Folgeaufgaben).
- `trips.calendar_event_id`, `transactions.trip_id`, `packing_lists.trip_id|outing_id` → Prozesse C/D.
- `transactions.category_id`, `budgets`, `recurring_expenses` → Prozess E.
