"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CalendarPlus, Copy, ExternalLink, Link2, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { addSubscription, createShareLink, deleteSubscription, revokeShareLink, syncSubscription, updateSubscription } from "./actions";
import { isGoogleCalendarUrl, type ShareKind } from "./schemas";

export interface SubscriptionView {
  id: string;
  name: string;
  isGoogle: boolean;
  enabled: boolean;
  categoryId: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastCount: number | null;
}

export interface ShareLinkView {
  id: string;
  kind: ShareKind;
  name: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** In der Zeitzone der Familie formatieren – gleiches Ergebnis auf Server und Gerät */
function useFormat() {
  const { family } = useFamily();
  const f = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: family.timezone });
  return (iso: string) => f.format(new Date(iso));
}

function SubHeading({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-fg-muted" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold">{title}</h3>
        {children && <p className="mt-0.5 text-sm text-fg-muted">{children}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fremde Kalender einbinden (Google & Co.)
// ---------------------------------------------------------------------------

export function CalendarSubscriptions({
  subscriptions,
  categories,
  canEdit,
}: {
  subscriptions: SubscriptionView[];
  categories: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const toast = useToast();
  const fmt = useFormat();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);

  const run = (fn: () => Promise<{ ok?: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast(res.error, "error");
      else if (res.message) toast(res.message);
    });

  return (
    <div className="grid gap-4">
      <SubHeading icon={<CalendarPlus className="size-[18px]" />} title="Google Kalender einbinden">
        Termine aus Google (oder einem anderen Kalender) hier anzeigen. Standardmäßig ist nichts verbunden. Abgleich etwa alle 3 Stunden beim Öffnen des Kalenders.
      </SubHeading>

      {subscriptions.length === 0 ? (
        <p className="rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">Noch kein Kalender verbunden.</p>
      ) : (
        <ul className="grid gap-2">
          {subscriptions.map((s) => (
            <li key={s.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="truncate">{s.name}</span>
                    {s.isGoogle && <Badge>Google</Badge>}
                  </p>
                  <p className="mt-0.5 text-[13px] text-fg-muted">
                    {!s.enabled
                      ? "Ausgeschaltet"
                      : s.lastError
                        ? null
                        : s.lastSyncedAt
                          ? `${s.lastCount ?? 0} Termine · aktualisiert ${fmt(s.lastSyncedAt)}`
                          : "Noch nicht abgeglichen"}
                  </p>
                  {s.enabled && s.lastError && (
                    <p className="mt-0.5 flex items-center gap-1 text-[13px] text-danger">
                      <AlertCircle className="size-3.5 shrink-0" aria-hidden /> {s.lastError}
                    </p>
                  )}
                </div>
                <Switch
                  checked={s.enabled}
                  disabled={!canEdit || pending}
                  onCheckedChange={(c) => run(() => updateSubscription(s.id, { enabled: c }))}
                  aria-label={`${s.name} anzeigen`}
                />
              </div>
              {canEdit && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Select
                    aria-label={`Kategorie für ${s.name}`}
                    className="h-9 w-auto text-sm"
                    defaultValue={s.categoryId ?? ""}
                    disabled={pending}
                    onChange={(e) => run(() => updateSubscription(s.id, { categoryId: e.target.value || null }))}
                  >
                    <option value="">Ohne Kategorie</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  {s.enabled && (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => syncSubscription(s.id))}>
                      <RefreshCw className="size-4" aria-hidden /> Jetzt aktualisieren
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      if (confirm(`„${s.name}“ entfernen? Die übernommenen Termine verschwinden aus dem Familienkalender.`)) run(() => deleteSubscription(s.id));
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden /> Entfernen
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? (
        <div>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            <CalendarPlus className="size-4" aria-hidden /> Kalender verbinden
          </Button>
        </div>
      ) : (
        <p className="text-[13px] text-fg-subtle">Nur Personen mit Schreibrecht im Kalender können Kalender verbinden.</p>
      )}
      <p className="text-[13px] text-fg-subtle">
        Übernommene Termine kommen aus dem anderen Kalender – Änderungen dort erscheinen hier beim nächsten Abgleich. Ändern solltest du sie deshalb im Ursprungskalender.
      </p>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent title="Kalender verbinden" description="🔌 Die Termine werden über die geheime iCal-Adresse gelesen – ohne Google-Passwort.">
          <SubscriptionForm categories={categories} onDone={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SubscriptionForm({ categories, onDone }: { categories: { id: string; name: string }[]; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState("Google Kalender");
  const [url, setUrl] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await addSubscription({ name, url, categoryId });
          if (res.error) setError(res.error);
          else {
            toast(res.message ?? "Gespeichert");
            onDone();
          }
        });
      }}
    >
      <details className="rounded-md bg-surface-2 px-3 py-2.5 text-sm" open>
        <summary className="cursor-pointer font-medium">So findest du die Adresse in Google</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-fg-muted">
          <li>calendar.google.com am Computer öffnen</li>
          <li>Beim Kalender auf ⋮ → „Einstellungen und Freigabe“</li>
          <li>Ganz unten „Privatadresse im iCal-Format“ kopieren</li>
          <li>Hier einfügen</li>
        </ol>
        <p className="mt-2 text-[13px] text-fg-subtle">Die Adresse ist geheim: Wer sie kennt, kann den Kalender lesen. Sie wird nur serverseitig verwendet und hier nicht wieder angezeigt.</p>
      </details>
      <Field label="Name" htmlFor="sub-name">
        <Input id="sub-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </Field>
      <Field label="Kalender-Adresse (iCal)" htmlFor="sub-url" error={error ?? undefined}>
        <Input
          id="sub-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
          inputMode="url"
          autoComplete="off"
          required
        />
      </Field>
      {url && !isGoogleCalendarUrl(url.trim()) && <p className="-mt-2 text-[13px] text-fg-subtle">Kein Google-Link erkannt – andere iCal-Adressen funktionieren auch.</p>}
      <Field label="Kategorie im Familienkalender" htmlFor="sub-category">
        <Select id="sub-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Ohne Kategorie</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" loading={pending}>
        Verbinden
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Geheime Links: Kalender-Feed & Wanddisplay
// ---------------------------------------------------------------------------

const SHARE_TEXT: Record<ShareKind, { defaultName: string; create: string; empty: string }> = {
  calendar_feed: { defaultName: "Google Kalender", create: "Feed-Adresse erstellen", empty: "Noch keine Feed-Adresse." },
  display: { defaultName: "Küche", create: "Display-Link erstellen", empty: "Noch kein Wanddisplay eingerichtet." },
};

export function ShareLinks({ kind, links, canEdit }: { kind: ShareKind; links: ShareLinkView[]; canEdit: boolean }) {
  const toast = useToast();
  const fmt = useFormat();
  const [pending, start] = useTransition();
  const [name, setName] = useState(SHARE_TEXT[kind].defaultName);
  const [created, setCreated] = useState<string | null>(null);
  const own = links.filter((l) => l.kind === kind);
  const inputId = `share-${kind}-name`;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kopiert");
    } catch {
      toast("Kopieren nicht möglich – bitte markieren und kopieren.", "error");
    }
  };

  if (!canEdit) return <p className="text-[13px] text-fg-subtle">Nur Administratoren können diese Links erstellen.</p>;

  return (
    <div className="grid gap-3">
      {own.length === 0 ? (
        <p className="rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">{SHARE_TEXT[kind].empty}</p>
      ) : (
        <ul className="grid gap-1.5">
          {own.map((l) => (
            <li key={l.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
              <Link2 className="size-4 shrink-0 text-fg-subtle" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">{l.name}</p>
                <p className="text-[12px] text-fg-subtle">
                  {l.hint}… · {l.lastUsedAt ? `zuletzt genutzt ${fmt(l.lastUsedAt)}` : "noch nicht genutzt"}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (!confirm(`Link „${l.name}“ widerrufen? Er funktioniert danach sofort nicht mehr.`)) return;
                  start(async () => {
                    const res = await revokeShareLink(l.id);
                    toast(res.error ?? res.message ?? "Widerrufen", res.error ? "error" : undefined);
                  });
                }}
              >
                Widerrufen
              </Button>
            </li>
          ))}
        </ul>
      )}

      {created ? (
        <div className="grid gap-2 rounded-lg border border-success/40 bg-success/5 p-3" role="status">
          <p className="text-sm font-medium">Dein neuer Link – nur jetzt sichtbar:</p>
          <Input readOnly value={created} aria-label="Neuer geheimer Link" onFocus={(e) => e.currentTarget.select()} className="font-mono text-[13px]" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => copy(created)}>
              <Copy className="size-4" aria-hidden /> Kopieren
            </Button>
            {kind === "display" && (
              <Button size="sm" variant="ghost" asChild>
                <a href={created} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden /> Öffnen
                </a>
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
              Fertig
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createShareLink({ kind, name });
              if (res.error || !res.url) toast(res.error ?? "Link konnte nicht erstellt werden.", "error");
              else setCreated(res.url);
            });
          }}
        >
          <Field label={kind === "display" ? "Name des Geräts" : "Wofür?"} htmlFor={inputId} className="min-w-40 flex-1">
            <Input id={inputId} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
          </Field>
          <Button type="submit" variant="secondary" loading={pending}>
            {SHARE_TEXT[kind].create}
          </Button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bereich „Verbindungen“ in den Einstellungen
// ---------------------------------------------------------------------------

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-muted">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  );
}

export function ConnectionsPanel({
  subscriptions,
  categories,
  shareLinks,
  canEditCalendar,
  isAdmin,
}: {
  subscriptions: SubscriptionView[];
  categories: { id: string; name: string }[];
  shareLinks: ShareLinkView[];
  canEditCalendar: boolean;
  isAdmin: boolean;
}) {
  return (
    <div className="grid gap-6 divide-y divide-border [&>*:not(:first-child)]:pt-6">
      {canEditCalendar && <CalendarSubscriptions subscriptions={subscriptions} categories={categories} canEdit={canEditCalendar} />}

      <div className="grid gap-4">
        <SubHeading icon={<Link2 className="size-[18px]" />} title="Familienkalender in Google, Apple & Co.">
          Eine geheime Abo-Adresse: Eure Termine erscheinen dann auch im Kalender auf dem Handy – nur lesend, Aktualisierung durch Google/Apple meist alle paar Stunden.
        </SubHeading>
        {isAdmin && (
          <details className="rounded-md bg-surface-2 px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-medium">So geht’s</summary>
            <div className="mt-2 grid gap-2">
              <p className="text-sm font-medium">Google Kalender</p>
              <Steps items={["Adresse unten erstellen und kopieren", "calendar.google.com am Computer → links „Weitere Kalender +“ → „Per URL“", "Adresse einfügen → „Kalender hinzufügen“"]} />
              <p className="text-sm font-medium">iPhone / iPad</p>
              <Steps items={["Einstellungen → Apps → Kalender → Accounts → Account hinzufügen", "Andere → Kalenderabo hinzufügen → Adresse einfügen"]} />
            </div>
          </details>
        )}
        <ShareLinks kind="calendar_feed" links={shareLinks} canEdit={isAdmin} />
      </div>

      <div className="grid gap-4">
        <SubHeading icon={<span className="text-base">🖥️</span>} title="Wanddisplay">
          Großer Tagesüberblick fürs Tablet an der Wand: Uhr, Wetter, Termine, Müll, Essen, Aufgaben. Ohne Finanzen und Dokumente.
        </SubHeading>
        {isAdmin && (
          <details className="rounded-md bg-surface-2 px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-medium">Einrichtung auf Fire-Tablet und iPad</summary>
            <div className="mt-2 grid gap-2">
              <p className="text-sm font-medium">Amazon Fire Tablet</p>
              <Steps
                items={[
                  "Display-Link unten erstellen und z. B. per Mail ans Tablet schicken",
                  "Im Silk-Browser öffnen → Menü → „Zum Startbildschirm hinzufügen“",
                  "Bildschirm-Timeout: Einstellungen → Display → Ruhezustand auf maximal (am Ladekabel lassen)",
                  "Optional: App „Fully Kiosk Browser“ für echten Dauerbetrieb und Vollbild",
                ]}
              />
              <p className="text-sm font-medium">iPad</p>
              <Steps
                items={[
                  "Link in Safari öffnen → Teilen → „Zum Home-Bildschirm“",
                  "Einstellungen → Anzeige & Helligkeit → Automatische Sperre: Nie",
                  "Optional: Bedienungshilfen → Geführter Zugriff, damit nur das Display läuft",
                ]}
              />
            </div>
          </details>
        )}
        <ShareLinks kind="display" links={shareLinks} canEdit={isAdmin} />
      </div>

      <div className="grid gap-3">
        <SubHeading icon={<span className="text-base">🔵</span>} title="Alexa">
          Alexa liest eure Familientermine über den Google Kalender – ganz ohne eigenen Skill.
        </SubHeading>
        <Steps
          items={[
            "Oben die Kalender-Abo-Adresse in Google Kalender hinzufügen",
            "Alexa-App → Mehr → Einstellungen → Kalender & E-Mail → Google verbinden",
            "Dann z. B.: „Alexa, was steht morgen an?“",
            "Echo Show: Den Wanddisplay-Link im Silk-Browser öffnen („Alexa, öffne Silk“)",
          ]}
        />
        <p className="text-[13px] text-fg-subtle">Wichtig: In der Alexa-App beim Google-Konto euren Familienkalender (Name eurer Familie) auswählen. Ob Alexa per Adresse abonnierte Kalender vorliest, hängt von Amazon ab – bitte einmal ausprobieren. Neue Termine erscheinen mit der Verzögerung von Google (meist einige Stunden).</p>
      </div>
    </div>
  );
}
