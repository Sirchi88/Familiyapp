# Architektur – Family Hub

## 1. Technische Bestandsaufnahme (Ausgangslage)

Das Repository enthielt beim Start nur eine `README.md` (Initial Commit). Es gab keine
bestehende Architektur, keine Abhängigkeiten und kein Datenmodell, das übernommen werden
konnte. Die Architektur wurde daher neu aufgesetzt.

## 2. Technologie-Stack

| Bereich | Wahl | Begründung |
|---|---|---|
| Framework | **Next.js 16** (App Router, React 19, TypeScript strict) | Server Components, Server Actions, Route Handler für sensible/KI-Vorgänge |
| Styling | **Tailwind CSS 4** mit eigenem Token-System | Konsistente Gestaltung, Dark Mode über CSS-Variablen |
| UI-Primitive | **Radix UI** (Dialog, Switch, Slot) + eigene Komponenten in `src/components/ui` | Barrierefreiheit (Fokus, ARIA) ohne fremdes Design aufzuzwingen |
| Icons | lucide-react | Einheitlicher, ruhiger Strich |
| Backend | **Supabase** (Auth, PostgreSQL, Storage, Realtime) | Auth + RLS + Echtzeit aus einer Hand |
| Validierung | **zod** – im Client-Formular *und* in jeder Server Action | Eingaben werden nie ungeprüft gespeichert |
| Drag & Drop | dnd-kit | Touch-tauglich, tastaturbedienbar |
| Tests | pgTAP (Datenbank/RLS), Vitest (Logik), Playwright (End-to-End) | |

### Entscheidungen

- **Cache Components deaktiviert.** Family Hub ist vollständig personalisiert. Klassisches
  dynamisches Rendering pro Request ist einfacher und sicherer; Caching erfolgt gezielt
  (z. B. Wetter 15 Minuten über `fetch`-Revalidierung).
- **Sicherheitsgrenze ist die Datenbank.** Jede Tabelle hat Row Level Security. Server Actions
  prüfen zusätzlich, aber die RLS-Policies sind maßgeblich – auch ein manipulierter Client
  kann keine fremden Daten lesen oder schreiben.
- **Kein Service-Role-Key in der App.** Alle Datenzugriffe laufen mit der Identität des Nutzers.
  Privilegierte Abläufe (Familie anlegen, Einladung annehmen) sind als geprüfte
  `security definer`-Funktionen in der Datenbank implementiert.
- **Mutationen über Server Actions**, Lesen in Server Components. Client Components erhalten
  über `FamilyProvider` nur einen reduzierten Kontext (keine E-Mails anderer Mitglieder o. Ä.).
- **Proxy** (`src/proxy.ts`, früher „Middleware“) erneuert die Session und leitet nicht
  angemeldete Nutzer um.
- **Keine Fantasiedaten.** Module, die noch nicht gebaut sind, erscheinen in Navigation und
  Dashboard deutlich als „Phase X“ markiert – ohne Platzhalterseiten oder Beispielinhalte.

## 3. Projektstruktur

```
src/
  app/                      Routen (App Router)
    (auth)/                 Anmeldung, Registrierung, Passwort vergessen
    (app)/                  Geschützter Bereich mit App-Shell
      page.tsx              Dashboard
      familie/              Familienverwaltung
      einstellungen/        Profil, Familie, Wohnort, Rollen
    auth/callback/          E-Mail-Links (PKCE / token_hash)
    einladung/[code]/       Einladungslinks
    onboarding/             Familie anlegen / beitreten
    api/weather, api/geocode  Serverseitige Integrationen
  components/
    ui/                     Designsystem-Bausteine (Button, Card, Sheet, Toast …)
    layout/                 App-Shell, Navigation, FamilyProvider
    brand/                  Logo
  features/<modul>/         Fachlogik je Bereich: actions.ts, schemas.ts, Komponenten
  lib/
    supabase/               Browser-, Server- und Proxy-Client
    family/context.ts       Data Access Layer: Nutzer, Familie, Rechte (pro Request gecacht)
    modules.ts              Navigation, Module, Rollen, Berechtigungslogik
    dates.ts                Zeitzonensichere Datumslogik
    weather/                Open-Meteo-Anbindung
  types/database.ts         Generiert aus dem echten Schema (npm run db:types)
supabase/
  migrations/               Versionierte SQL-Migrationen
  tests/                    pgTAP-Tests (RLS, Rollen, Einladungen)
tests/
  unit/                     Vitest
  e2e/                      Playwright-Smoke-Test
```

**Regel für neue Module:** Jedes Modul bekommt einen Ordner `src/features/<modul>` mit
`schemas.ts` (zod), `actions.ts` (Server Actions), UI-Komponenten und eine Migration mit RLS +
pgTAP-Test. Seiten unter `src/app/(app)/<route>` sind dünn und holen nur Daten.

## 4. Designsystem

- Tokens in `src/app/globals.css`: Flächen (`bg`, `surface`, `surface-2/3`), Text (`fg`,
  `fg-muted`, `fg-subtle`), Status, Radien (8/12/16/22 px), zwei Schattenstufen.
- Bereichsfarben: Kalender Blau, Essen Orange, Haushalt Türkis, Finanzen Grün,
  Ausflüge Violett, Familie Rosé, KI Lila – je mit eigener Dark-Mode-Variante.
- Mobile First: Tab-Leiste mit den vier häufigsten Bereichen + „Mehr“, Bottom Sheets statt
  Modalfenstern auf dem iPhone, Safe Areas, Touch-Ziele ≥ 44 px, Eingaben mit 16 px
  (verhindert iOS-Zoom). Ab 1024 px Seitenleiste.
- Bewegungen 160–260 ms, respektiert `prefers-reduced-motion`.

## 5. Berechtigungsmodell

Rollen: `admin`, `parent`, `child`, `caregiver`. Module: `dashboard, calendar, meals, shopping,
household, finance, trips, family, documents, ai, settings`. Stufen: `none < read < write`.

Effektives Recht = individuelle Freigabe (`member_permission_overrides`) › Rollenmatrix der
Familie (`family_role_permissions`) › Standard (`default_access`). Administratoren haben immer
Schreibrecht. Ausgewertet in SQL über `module_access()` / `has_module_access()` – künftige
Tabellen schützen sich einfach mit `using (has_module_access(family_id, '<modul>', 'read'))`.

Standard: Kinder und Betreuungspersonen sehen weder Finanzen noch Dokumente; Betreuungspersonen
sehen nur Übersicht, Kalender und Familie, bis ein Admin mehr freigibt.

## 6. KI-Architektur (Vorgriff auf Phase 7)

Die KI erhält keinen direkten Datenbankzugriff. Geplant ist eine Action-Registry
(`create_calendar_event`, `create_task`, …), deren Aufrufe serverseitig mit denselben
zod-Schemas validiert, mit den Rechten des Nutzers ausgeführt und in `ai_action_logs`
protokolliert werden. Änderungen an Kalender-/Familiendaten werden vor der Ausführung zur
Bestätigung angezeigt.
