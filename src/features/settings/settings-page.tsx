"use client";

import Link from "next/link";
import { useActionState, useEffect, useTransition } from "react";
import { Check, LogOut, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { ThemeToggle } from "@/components/layout/navigation";
import { signOut } from "@/features/auth/actions";
import { switchFamily, updateFamilySettings, updateProfile } from "@/features/family/actions";
import { TIMEZONES } from "@/features/family/constants";
import { STATES } from "@/lib/holidays";
import { initialActionState, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { LocationPicker } from "./location-picker";
import { PermissionsEditor, type OverrideMap, type RoleMatrix } from "./permissions-editor";
import { ConnectionsPanel, type ShareLinkView, type SubscriptionView } from "@/features/connections/connections-section";
import { NotificationSettings } from "@/features/notifications/notification-settings";
import type { NotificationPrefs } from "@/features/notifications/plan";

export interface NotificationsProps {
  configured: boolean;
  vapidPublicKey: string | null;
  prefs: NotificationPrefs;
  deviceCount: number;
  access: { calendar: boolean; documents: boolean; shopping: boolean };
}

export interface ConnectionsProps {
  subscriptions: SubscriptionView[];
  categories: { id: string; name: string }[];
  shareLinks: ShareLinkView[];
  canEditCalendar: boolean;
}

function Section({ id, title, description, children }: { id?: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
      <Card className="mt-3 p-4 sm:p-5">{children}</Card>
    </section>
  );
}

function useToastOnResult(state: ActionState) {
  const toast = useToast();
  useEffect(() => {
    if (state.ok) toast(state.message ?? "Gespeichert");
    else if (state.error) toast(state.error, "error");
  }, [state, toast]);
}

export function SettingsPage({
  profileName,
  families,
  permissions,
  aiDailyLimit,
  notifications,
  connections,
}: {
  aiDailyLimit: number;
  notifications: NotificationsProps;
  connections: ConnectionsProps;
  profileName: string;
  families: { id: string; name: string }[];
  permissions: { matrix: RoleMatrix; overrides: OverrideMap } | null;
}) {
  const { family, email, permissions: perms, me } = useFamily();
  const canEditFamily = hasAccess(perms.settings, "write");
  const toast = useToast();
  const [switching, startSwitch] = useTransition();

  const [profileState, profileAction, savingProfile] = useActionState(updateProfile, initialActionState);
  const [familyState, familyAction, savingFamily] = useActionState(updateFamilySettings, initialActionState);
  useToastOnResult(profileState);
  useToastOnResult(familyState);

  return (
    <div className="grid grid-cols-1 gap-8">
      <PageHeader title="Einstellungen" />

      <nav aria-label="Bereiche der Einstellungen" className="-mt-4 flex w-0 min-w-full gap-2 overflow-x-auto pb-1">
        {[
          ["#profil", "Profil"],
          ["#mitteilungen", "Mitteilungen"],
          ["#verbindungen", "Verbindungen"],
          ["#familie", "Familie"],
          ["#darstellung", "Darstellung"],
          ...(permissions && me.role === "admin" ? [["#rollen", "Rollen"]] : []),
        ].map(([href, label]) => (
          <a key={href} href={href} className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium text-fg-muted hover:bg-surface-3 hover:text-fg">
            {label}
          </a>
        ))}
      </nav>

      <Section id="profil" title="Profil">
        <form action={profileAction} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Anzeigename" htmlFor="profileName" error={profileState.fieldErrors?.displayName}>
            <Input id="profileName" name="displayName" defaultValue={profileName} />
          </Field>
          <Button type="submit" variant="secondary" loading={savingProfile}>
            Speichern
          </Button>
        </form>
        <p className="mt-3 text-sm text-fg-muted">Angemeldet als {email}</p>
        <p className="mt-1 text-[13px] text-fg-subtle">
          Name, Farbe und Geburtstag innerhalb der Familie änderst du im{" "}
          <Link href="/familie" className="underline underline-offset-2">
            Familienbereich
          </Link>
          .
        </p>
      </Section>

      <Section id="mitteilungen" title="Mitteilungen" description="Push-Nachrichten aufs Handy – für jede Person einzeln einstellbar.">
        <NotificationSettings
          configured={notifications.configured}
          vapidPublicKey={notifications.vapidPublicKey}
          initialPrefs={notifications.prefs}
          deviceCount={notifications.deviceCount}
          access={notifications.access}
        />
      </Section>

      <Section id="verbindungen" title="Verbindungen" description="Google Kalender, Kalender-Abo, Wanddisplay und Alexa – alles ist standardmäßig aus.">
        <ConnectionsPanel {...connections} isAdmin={canEditFamily} />
      </Section>

      <Section id="familie" title="Familie" description={canEditFamily ? undefined : "Nur Administratoren können diese Einstellungen ändern."}>
        <form action={familyAction} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Familienname" htmlFor="familyName" error={familyState.fieldErrors?.name}>
              <Input id="familyName" name="name" defaultValue={family.name} disabled={!canEditFamily} />
            </Field>
            <Field label="Zeitzone" htmlFor="timezone">
              <Select id="timezone" name="timezone" defaultValue={family.timezone} disabled={!canEditFamily}>
                {[...new Set([family.timezone, ...TIMEZONES])].map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace("_", " ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Bundesland" htmlFor="stateCode" hint="Für Feiertage und Schulferien im Kalender" error={familyState.fieldErrors?.stateCode}>
              <Select id="stateCode" name="stateCode" defaultValue={family.stateCode} disabled={!canEditFamily}>
                {Object.entries(STATES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="KI-Fragen pro Tag"
              htmlFor="aiDailyLimit"
              hint="Für die ganze Familie – schützt vor unerwarteten Kosten. 0 schaltet den Assistenten ab."
              error={familyState.fieldErrors?.aiDailyLimit}
            >
              <Input id="aiDailyLimit" name="aiDailyLimit" type="number" inputMode="numeric" min={0} max={1000} defaultValue={aiDailyLimit} disabled={!canEditFamily} />
            </Field>
          </div>
          {canEditFamily && (
            <div>
              <Button type="submit" variant="secondary" loading={savingFamily}>
                Speichern
              </Button>
            </div>
          )}
        </form>
      </Section>

      <Section id="wohnort" title="Wohnort" description="Wird für Wetter und später für Ausflugsentfernungen verwendet.">
        <LocationPicker current={family.locationName} canEdit={canEditFamily} />
      </Section>

      <Section id="darstellung" title="Darstellung">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[15px]">Hell, dunkel oder wie das System</span>
          <ThemeToggle />
        </div>
      </Section>

      {permissions && me.role === "admin" && (
        <Section id="rollen" title="Rollen & Berechtigungen">
          <PermissionsEditor matrix={permissions.matrix} overrides={permissions.overrides} />
        </Section>
      )}

      <Section title="Familien" description="Du kannst Mitglied mehrerer Familien sein, z. B. bei getrennt lebenden Eltern.">
        <ul className="grid gap-1.5">
          {families.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                disabled={switching || f.id === family.id}
                onClick={() =>
                  startSwitch(async () => {
                    const res = await switchFamily(f.id);
                    if (res.error) toast(res.error, "error");
                    else toast(`Gewechselt zu ${f.name}`);
                  })
                }
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-[15px] hover:bg-surface-2",
                  f.id === family.id && "bg-surface-2 font-medium",
                )}
              >
                {f.name}
                {f.id === family.id && <Check className="size-4 text-success" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
        <Button asChild variant="ghost" size="sm" className="mt-2">
          <Link href="/onboarding?neu=1">
            <Plus className="size-4" aria-hidden /> Weitere Familie anlegen oder beitreten
          </Link>
        </Button>
      </Section>

      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full sm:w-auto">
          <LogOut className="size-4" aria-hidden /> Abmelden
        </Button>
      </form>
    </div>
  );
}
