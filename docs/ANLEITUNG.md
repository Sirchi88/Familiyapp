# Family Hub online bringen – Schritt für Schritt

Diese Anleitung ist für Menschen ohne Programmierkenntnisse. Nimm dir **1–2 Stunden** Zeit und mach die
Schritte **der Reihe nach**. Hake ab, was erledigt ist.

> 🔒 **Goldene Regel:** Schlüssel, Passwörter und „Secret“-Werte gehören **nur** in die Felder bei Supabase,
> Vercel und cron-job.org – **niemals** in einen Chat, eine E-Mail, eine Notiz-App oder ein Foto.
> Bei Fragen schick lieber einen Screenshot, auf dem die Werte **abgedeckt** sind.

Hinweis: Websites ändern ihre Menüs gelegentlich. Wenn ein Knopf etwas anders heißt, such nach dem
ähnlichsten Begriff – oder frag nach.

---

## Übersicht: Was wird wofür gebraucht?

| Dienst | Wofür | Kosten | Pflicht? |
|---|---|---|---|
| **GitHub** | Dort liegt der Programmcode | kostenlos | ✅ (hast du schon) |
| **Supabase** | Datenbank, Anmeldung, Dateispeicher | kostenlos (Free-Plan) | ✅ |
| **Vercel** | Stellt die App ins Internet | kostenlos (Hobby-Plan) | ✅ |
| **Brevo** (oder anderer E-Mail-Dienst) | Bestätigungs-E-Mails an die Familie | kostenlos bis 300 Mails/Tag | ✅ empfohlen |
| **Anthropic** | KI-Assistent | nach Verbrauch, mit Limit | optional |
| **cron-job.org** | Weckt die App alle 15 Min. für Push-Mitteilungen | kostenlos | optional (für Push) |

Lege dir am besten eine Notiz **nur auf deinem Rechner** oder einen Passwort-Manager an, in die du
die Werte während der Einrichtung zwischenspeicherst. Lösche sie danach.

---

## Schritt 1 – Code auf den Hauptzweig bringen (GitHub)

Der fertige Code liegt im Zweig `claude/epic-babbage-k2toeo`. Vercel veröffentlicht standardmäßig den
Zweig `main`.

1. Öffne **github.com** und melde dich an.
2. Öffne dein Repository **familiyapp**.
3. Oben erscheint meist ein gelber Hinweis „claude/epic-babbage-k2toeo had recent pushes“ mit dem Knopf
   **„Compare & pull request“** – klicken.
   - Falls nicht: Reiter **„Pull requests“** → **„New pull request“** → links `base: main`,
     rechts `compare: claude/epic-babbage-k2toeo` auswählen.
4. **„Create pull request“** klicken, danach **„Merge pull request“** → **„Confirm merge“**.

✅ Fertig, wenn im Reiter „Code“ beim Zweig `main` der Ordner `supabase/migrations` mit 8 Dateien zu sehen ist.

---

## Schritt 2 – Supabase einrichten (Datenbank)

### 2.1 Projekt öffnen

1. **supabase.com** → **„Sign in“** → dein Projekt **„Familyapp Sirch“** öffnen.
   - Falls es noch nicht existiert: **„New project“**, Name `Familyapp Sirch`, Region **Central EU (Frankfurt)**,
     ein starkes Datenbank-Passwort vergeben (**im Passwort-Manager speichern**), **„Create new project“**
     und 2–3 Minuten warten.

### 2.2 Datenbank-Tabellen anlegen (8 Dateien, genau in dieser Reihenfolge)

Die Dateien findest du auf GitHub im Ordner `supabase/migrations`:

| Nr. | Datei |
|---|---|
| 1 | `20261203120000_core_family.sql` |
| 2 | `20261204090000_calendar_household.sql` |
| 3 | `20261205090000_meals_shopping.sql` |
| 4 | `20261206090000_finance.sql` |
| 5 | `20261207090000_outings.sql` |
| 6 | `20261208090000_documents_contacts.sql` |
| 7 | `20261209090000_ai_assistant.sql` |
| 8 | `20261210090000_connections_push_display.sql` |

Für **jede** Datei, beginnend mit Nr. 1:

1. Auf GitHub die Datei anklicken.
2. Rechts oben über dem Inhalt auf das **Kopieren-Symbol** („Copy raw file“, zwei übereinanderliegende
   Rechtecke) klicken.
3. In Supabase links im Menü **„SQL Editor“** öffnen → **„+ New query“** (oder „New SQL snippet“).
4. In das leere Feld klicken, **Strg + V** (Mac: **Cmd + V**) zum Einfügen.
5. Unten rechts **„Run“** klicken (oder **Strg + Enter**).
6. Unten muss **„Success. No rows returned“** stehen.
   - Kommt eine Warnung wie „destructive operation“: auf **„Run this query“** bestätigen.
   - Kommt ein **roter Fehler**: **aufhören**, nicht weitermachen und mir die Fehlermeldung schicken
     (die enthält keine Geheimnisse).
7. Nächste Datei.

⚠️ Jede Datei **nur einmal** ausführen.

✅ Fertig, wenn links unter **„Table Editor“** viele Tabellen wie `families`, `calendar_events`,
`shopping_items`, `documents` stehen.

### 2.3 Die drei Supabase-Werte heraussuchen

Links unten **Zahnrad „Project Settings“**:

| Wert | Wo | Wie sieht er aus | Geheim? |
|---|---|---|---|
| **Project URL** | „Data API“ (oder „API“) → *Project URL* | `https://abcdefgh.supabase.co` | nein |
| **Publishable key** | „API Keys“ → *Publishable key* | beginnt mit `sb_publishable_` | nein |
| **Secret key** | „API Keys“ → *Secret keys* → ggf. „Create new secret key“ → Auge-Symbol zum Anzeigen | beginnt mit `sb_secret_` | **JA – streng geheim** |

Der Secret key wird nur für die Push-Mitteilungen gebraucht. Wenn du keine Push-Mitteilungen willst,
brauchst du ihn nicht.

---

## Schritt 3 – Vercel: App ins Internet stellen

### 3.1 Projekt anlegen

1. **vercel.com** → **„Sign Up“** → **„Continue with GitHub“** (gleiches Konto wie oben), Plan **Hobby**.
2. **„Add New…“** → **„Project“**.
3. Bei **familiyapp** auf **„Import“** klicken.
   - Wird das Repository nicht angezeigt: **„Adjust GitHub App Permissions“** klicken und Zugriff auf
     `familiyapp` erlauben.
4. *Framework Preset* sollte automatisch **Next.js** sein. Nichts weiter ändern.
5. **„Environment Variables“** aufklappen und diese drei eintragen (jeweils *Key* links, *Value* rechts,
   dann **„Add“**):

| Key | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | deine Project URL aus 2.3 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | dein Publishable key aus 2.3 |
| `NEXT_PUBLIC_SITE_URL` | erst mal `https://example.com` (wird gleich korrigiert) |

6. **„Deploy“** klicken und 2–3 Minuten warten, bis Konfetti kommt 🎉.

### 3.2 Richtige Adresse eintragen

1. Auf **„Continue to Dashboard“**. Oben steht unter *Domains* eure Adresse, z. B.
   `familiyapp.vercel.app` – **merken** (das ist ab jetzt „eure App-Adresse“).
2. **„Settings“** → **„Environment Variables“** → bei `NEXT_PUBLIC_SITE_URL` auf **⋯ → Edit** →
   Wert auf `https://familiyapp.vercel.app` (eure echte Adresse, **ohne** Schrägstrich am Ende) → **Save**.
3. Reiter **„Deployments“** → beim obersten Eintrag **⋯ → „Redeploy“** → **„Redeploy“**.

> 💡 **Merksatz:** Nach **jeder** Änderung an Environment Variables muss man **„Redeploy“** machen,
> sonst merkt die App nichts davon.

---

## Schritt 4 – Supabase: Anmelde-Adressen eintragen

1. Supabase → links **„Authentication“** → **„URL Configuration“**.
2. **Site URL:** `https://familiyapp.vercel.app` (eure App-Adresse) → **Save**.
3. **Redirect URLs** → **„Add URL“** → `https://familiyapp.vercel.app/auth/callback` → **Save URLs**.

Ohne diesen Schritt führen die Links in den Bestätigungs-E-Mails ins Leere.

---

## Schritt 5 – E-Mail-Versand einrichten (Brevo)

Der eingebaute E-Mail-Versand von Supabase schickt nur sehr wenige Mails und ist nur zum Testen gedacht.
Damit Partner, Kinder und Oma ihre Bestätigungs- und „Passwort vergessen“-Mails sicher bekommen:

1. **brevo.com** → kostenloses Konto anlegen.
2. Absender bestätigen: **„Senders, Domains & Dedicated IPs“** (oder „Absender“) → **„Add a sender“** →
   deine E-Mail-Adresse eintragen → Bestätigungsmail im Postfach anklicken.
3. **SMTP & API** → Reiter **SMTP** → **„Generate a new SMTP key“** → Schlüssel kopieren (**geheim**).
   Auf der Seite stehen auch *SMTP Server* (`smtp-relay.brevo.com`), *Port* (`587`) und *Login*.
4. Supabase → **Authentication** → **„Emails“** (oder „Settings“) → **„SMTP Settings“** →
   **„Enable Custom SMTP“** einschalten und ausfüllen:

| Feld | Wert |
|---|---|
| Sender email | die bei Brevo bestätigte Adresse |
| Sender name | `Family Hub` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | der *Login* von der Brevo-SMTP-Seite |
| Password | der SMTP-Schlüssel aus Punkt 3 |

5. **Save**.

✅ Test: In der App mit einer zweiten E-Mail-Adresse registrieren – die Bestätigungsmail sollte in
wenigen Minuten ankommen (auch im Spam-Ordner schauen).

---

## Schritt 6 – KI-Assistent (optional, kostet nach Verbrauch)

1. **console.anthropic.com** → Konto anlegen.
2. **Billing** (Abrechnung): Zahlungsmethode hinterlegen und Guthaben kaufen (z. B. 10 $).
3. **Limits** (oder „Spend limits“): ein **monatliches Ausgabenlimit** setzen, z. B. 10 $. So kann
   nie mehr ausgegeben werden.
4. **API Keys** → **„Create Key“** → Name `Family Hub` → Schlüssel **sofort kopieren** (er wird nur
   einmal angezeigt; beginnt mit `sk-ant-`, **geheim**).
5. Vercel → **Settings → Environment Variables** → Key `ANTHROPIC_API_KEY`, Value = der Schlüssel → **Save**.
6. **Redeploy** (siehe Merksatz).

Zusätzlicher Schutz in der App: **Einstellungen → Familie → KI-Fragen pro Tag** (Standard 60).

---

## Schritt 7 – Push-Mitteilungen (optional)

### 7.1 Schlüssel erzeugen – direkt im Browser, ohne Programme

1. Am **Computer** Google Chrome öffnen, in die Adresszeile `about:blank` eingeben, Enter.
2. **F12** drücken (Mac: **Cmd + Option + J**) → Reiter **„Console“**.
3. Diesen Text komplett kopieren, unten in die Konsole einfügen und **Enter** drücken:

```js
(async () => {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
  const b64 = (a) => btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const secret = b64(crypto.getRandomValues(new Uint8Array(32)));
  console.log("NEXT_PUBLIC_VAPID_PUBLIC_KEY=" + b64(pub));
  console.log("VAPID_PRIVATE_KEY=" + jwk.d);
  console.log("CRON_SECRET=" + secret);
})();
```

   - Meldet Chrome „Einfügen nicht erlaubt“: `allow pasting` eintippen, Enter, dann nochmal einfügen.
4. Es erscheinen **drei Zeilen**. Das Programm läuft nur in deinem Browser – nichts wird verschickt.
   Fenster danach schließen.

### 7.2 In Vercel eintragen

Vercel → **Settings → Environment Variables**, vier neue Einträge (jeweils den Teil **nach** dem `=`
als Value):

| Key | Value | Geheim? |
|---|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | aus Zeile 1 | nein |
| `VAPID_PRIVATE_KEY` | aus Zeile 2 | **ja** |
| `CRON_SECRET` | aus Zeile 3 (auch für 7.3 merken!) | **ja** |
| `SUPABASE_SECRET_KEY` | Secret key aus 2.3 (`sb_secret_…`) | **ja** |

Dann **Redeploy**.

### 7.3 Zeitgeber einrichten (cron-job.org)

Die App muss alle 15 Minuten „geweckt“ werden, um zu prüfen, ob eine Mitteilung fällig ist.

1. **cron-job.org** → **„Sign up“** (kostenlos) → E-Mail bestätigen → anmelden.
2. **„Cronjobs“** → **„Create cronjob“**.
3. **Title:** `Family Hub Mitteilungen`
4. **URL:** `https://familiyapp.vercel.app/api/cron/notifications` (eure App-Adresse + `/api/cron/notifications`)
5. **Execution schedule:** „Every 15 minutes“.
6. Reiter **„Advanced“** → bei **Headers** auf **„Add header“**:
   - Key: `Authorization`
   - Value: `Bearer ` + dein CRON_SECRET (also das Wort **Bearer**, **ein Leerzeichen**, dann der Wert)
7. **„Create“** / **„Save“**.
8. Beim Job auf **„Test run“** klicken. Die Antwort sollte `"ok":true` enthalten.
   - `401` → CRON_SECRET falsch abgeschrieben oder „Bearer “ fehlt.
   - `503` → eine der vier Variablen fehlt oder Redeploy vergessen.

---

## Schritt 8 – Erste Schritte in der App

1. Eure App-Adresse öffnen → **Registrieren** → E-Mail bestätigen → **Familie anlegen**.
2. **Einstellungen → Wohnort**: Ort suchen und auswählen (für Wetter).
3. **Familie → „Mitglied hinzufügen“** für alle Familienmitglieder (Kinder ohne Handy brauchen kein Konto).
   Für Partner/Partnerin: **„Einladung erstellen“** → Link teilen.
4. **Müllkalender:** Im Internet nach „Abfuhrkalender Landkreis Unterallgäu“ suchen, eure Gemeinde/Straße
   wählen und den Kalender als **iCal/ICS** herunterladen (oder den Abo-Link kopieren). In der App:
   **Haushalt → Müll → Importieren**.

---

## Schritt 9 – App aufs Handy holen und Mitteilungen einschalten

**iPhone / iPad (ab iOS 16.4):**
1. App-Adresse in **Safari** öffnen (nicht Chrome) und anmelden.
2. Unten **Teilen-Symbol** (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
3. Die App **über das neue Symbol** öffnen (wichtig!) → **Einstellungen → Mitteilungen → „Aktivieren“**
   → bei der Frage **„Erlauben“**.
4. **„Test senden“** – nach ein paar Sekunden kommt eine Mitteilung.

**Android:**
1. App-Adresse in **Chrome** öffnen → **⋮** → **„App installieren“** bzw. „Zum Startbildschirm hinzufügen“.
2. **Einstellungen → Mitteilungen → „Aktivieren“** → **„Zulassen“** → **„Test senden“**.

Darunter kann jede Person selbst einstellen, welche Mitteilungen sie bekommen möchte.

---

## Schritt 10 – Google Kalender (optional)

### A) Google-Termine in Family Hub anzeigen
1. Am **Computer** auf **calendar.google.com**.
2. Links bei deinem Kalender auf **⋮** → **„Einstellungen und Freigabe“**.
3. Ganz nach unten scrollen → **„Privatadresse im iCal-Format“** → Kopieren-Symbol.
4. Family Hub → **Einstellungen → Verbindungen → „Kalender verbinden“** → Adresse einfügen → **Verbinden**.

### B) Family-Hub-Termine in Google anzeigen (und damit auch bei Alexa)
1. Family Hub → **Einstellungen → Verbindungen → Familienkalender in Google, Apple & Co.** →
   **„Feed-Adresse erstellen“** → **„Kopieren“** (wird nur einmal angezeigt!).
2. **calendar.google.com** → links neben „Weitere Kalender“ auf **+** → **„Per URL“** → einfügen →
   **„Kalender hinzufügen“**.
3. Google aktualisiert solche Kalender von selbst, meist alle paar Stunden.

### C) Alexa
1. Teil B erledigen.
2. **Alexa-App** → **Mehr** → **Einstellungen** → **Kalender & E-Mail** → **Google** verbinden → den
   Familienkalender auswählen.
3. Probieren: „Alexa, was steht morgen an?“ (Ob Alexa abonnierte Kalender vorliest, entscheidet Amazon –
   einfach testen.)

---

## Schritt 11 – Wanddisplay (optional)

1. Family Hub → **Einstellungen → Verbindungen → Wanddisplay** → Name (z. B. „Küche“) →
   **„Display-Link erstellen“** → **„Kopieren“**. Am einfachsten schickst du dir den Link per E-Mail an
   eine Adresse, die auf dem Tablet abrufbar ist.

**Amazon Fire Tablet:**
1. Link im **Silk-Browser** öffnen.
2. Menü (☰ oder ⋮) → **„Zum Startbildschirm hinzufügen“**.
3. **Einstellungen → Anzeige → Ruhezustand / Bildschirm-Timeout** auf den längsten Wert.
4. Tablet am Ladekabel lassen. Die Anzeige versucht selbst, den Bildschirm wach zu halten.
5. Geht der Bildschirm trotzdem aus oder lädt die Seite auf dem alten Gerät nicht richtig: sag Bescheid.

**iPad:**
1. Link in **Safari** öffnen → **Teilen** → **„Zum Home-Bildschirm“**, dann über das Symbol öffnen.
2. **Einstellungen → Anzeige & Helligkeit → Automatische Sperre → Nie**.
3. Optional: **Einstellungen → Bedienungshilfen → Geführter Zugriff** einschalten. Dann in der App dreimal
   die obere Taste/Home-Taste drücken → **Starten**. So bleibt nur das Display offen.

Link verloren oder Tablet weg? In den Einstellungen **„Widerrufen“** – der Link funktioniert dann sofort
nicht mehr.

---

## Spickzettel: alle Werte bei Vercel

| Key | Woher | Geheim? | Pflicht? |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings | nein | ✅ |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys | nein | ✅ |
| `NEXT_PUBLIC_SITE_URL` | eure Vercel-Adresse | nein | ✅ |
| `ANTHROPIC_API_KEY` | console.anthropic.com | **ja** | für KI |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Schritt 7.1 | nein | für Push |
| `VAPID_PRIVATE_KEY` | Schritt 7.1 | **ja** | für Push |
| `CRON_SECRET` | Schritt 7.1 | **ja** | für Push |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys → Secret | **ja** | für Push |

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Seite zeigt nur einen Fehler | Meist fehlen `NEXT_PUBLIC_SUPABASE_URL`/`…PUBLISHABLE_KEY` oder sind falsch → korrigieren → Redeploy |
| Bestätigungs-Link führt zu Fehlerseite | Schritt 4 prüfen (Adresse genau gleich, mit `https://`) |
| Keine Bestätigungs-E-Mail | Spam-Ordner; Schritt 5 prüfen |
| Assistent sagt „nicht eingerichtet“ | `ANTHROPIC_API_KEY` fehlt oder kein Redeploy |
| „Mitteilungen sind auf dem Server noch nicht eingerichtet“ | Schritt 7.2 + Redeploy |
| iPhone zeigt keinen „Aktivieren“-Knopf | App muss über das Home-Bildschirm-Symbol geöffnet sein |
| Test-Mitteilung kommt, sonst nichts | cron-job.org prüfen (Schritt 7.3, „Test run“) |
