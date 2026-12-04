"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BellOff, BellRing, CakeSlice, CalendarClock, FileWarning, Info, ShoppingCart, Sunrise, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { removePushSubscription, savePushSubscription, sendTestNotification, updateNotificationPrefs } from "./actions";
import { LEAD_OPTIONS, type NotificationPrefs } from "./plan";

type DeviceState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function base64UrlToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function useDevice(vapidKey: string | null) {
  const [state, setState] = useState<DeviceState>("loading");
  const [endpoint, setEndpoint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        if (!cancelled) setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (cancelled) return;
      setEndpoint(sub?.endpoint ?? null);
      setState(sub ? "on" : "off");
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable(): Promise<string | null> {
    if (!vapidKey) return "Mitteilungen sind auf dem Server noch nicht eingerichtet.";
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState(permission === "denied" ? "denied" : "off");
      return permission === "denied" ? "Mitteilungen wurden im Browser blockiert." : "Keine Erlaubnis erteilt.";
    }
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }));
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToUint8Array(vapidKey) });
    const res = await savePushSubscription(sub.toJSON(), navigator.userAgent);
    if (res.error) {
      await sub.unsubscribe().catch(() => {});
      return res.error;
    }
    setEndpoint(sub.endpoint);
    setState("on");
    return null;
  }

  async function disable(): Promise<string | null> {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    const ep = sub?.endpoint ?? endpoint;
    await sub?.unsubscribe().catch(() => {});
    if (ep) {
      const res = await removePushSubscription(ep);
      if (res.error) return res.error;
    }
    setEndpoint(null);
    setState("off");
    return null;
  }

  return { state, enable, disable };
}

function Row({
  icon,
  title,
  description,
  checked,
  onChange,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-fg-muted" aria-hidden>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{title}</p>
          <p className="text-[13px] text-fg-muted">{description}</p>
        </div>
        <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
      </div>
      {checked && children && <div className="mt-2 flex flex-wrap items-center gap-2 pl-12 text-sm">{children}</div>}
    </li>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-fg-muted">
      {label}
      <input
        type="time"
        value={value}
        step={900}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="h-9 rounded-md border border-border bg-surface px-2 text-[15px] text-fg"
        aria-label={label}
      />
    </label>
  );
}

export function NotificationSettings({
  configured,
  vapidPublicKey,
  initialPrefs,
  deviceCount,
  access,
}: {
  configured: boolean;
  vapidPublicKey: string | null;
  initialPrefs: NotificationPrefs;
  deviceCount: number;
  access: { calendar: boolean; documents: boolean; shopping: boolean };
}) {
  const toast = useToast();
  const device = useDevice(configured ? vapidPublicKey : null);
  const [prefs, setPrefs] = useState(initialPrefs);
  const [busy, startBusy] = useTransition();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = (patch: Partial<NotificationPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const res = await updateNotificationPrefs(next);
      if (res.error) toast(res.error, "error");
    }, 400);
  };

  const run = (fn: () => Promise<string | null>, success: string) =>
    startBusy(async () => {
      try {
        const error = await fn();
        toast(error ?? success, error ? "error" : undefined);
      } catch {
        toast("Das hat nicht geklappt. Bitte erneut versuchen.", "error");
      }
    });

  return (
    <div className="grid gap-5">
      {!configured ? (
        <p className="flex gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          🔌 Mitteilungen sind auf dem Server noch nicht eingerichtet. Ein Administrator muss dafür die VAPID-Schlüssel hinterlegen (siehe Einrichtungsanleitung). Deine Auswahl unten wird trotzdem gespeichert.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
          {device.state === "on" ? <BellRing className="size-5 text-success" aria-hidden /> : <BellOff className="size-5 text-fg-subtle" aria-hidden />}
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {device.state === "on" ? "Auf diesem Gerät aktiv" : device.state === "loading" ? "Wird geprüft …" : "Auf diesem Gerät aus"}
            </p>
            <p className="text-[13px] text-fg-muted">
              {device.state === "ios-install" && "iPhone/iPad: Erst über „Teilen → Zum Home-Bildschirm“ hinzufügen und die App von dort öffnen."}
              {device.state === "unsupported" && "Dieser Browser unterstützt keine Mitteilungen."}
              {device.state === "denied" && "Im Browser blockiert – bitte in den Website-Einstellungen erlauben."}
              {(device.state === "on" || device.state === "off") && `Aktiv auf ${deviceCount} ${deviceCount === 1 ? "Gerät" : "Geräten"} von dir`}
            </p>
          </div>
          {device.state === "off" && (
            <Button loading={busy} onClick={() => run(device.enable, "Mitteilungen aktiviert")}>
              Aktivieren
            </Button>
          )}
          {device.state === "on" && (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => run(async () => { const r = await sendTestNotification(); return r.error ?? null; }, "Test gesendet")}>
                Test senden
              </Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(device.disable, "Auf diesem Gerät ausgeschaltet")}>
                Ausschalten
              </Button>
            </div>
          )}
        </div>
      )}

      <div>
        <p className="mb-3 text-sm font-medium text-fg-muted">Worüber möchtest du informiert werden?</p>
        <ul className="divide-y divide-border">
          {access.calendar && (
            <Row icon={<CalendarClock className="size-[18px]" />} title="Anstehende Termine" description="Erinnerung vor jedem Termin" checked={prefs.events} onChange={(v) => update({ events: v })}>
              <Select aria-label="Vorlaufzeit" className="h-9 w-auto text-sm" value={prefs.eventLeadMinutes} onChange={(e) => update({ eventLeadMinutes: Number(e.target.value) })}>
                {LEAD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
              <label className="flex items-center gap-2 text-fg-muted">
                <Switch checked={prefs.eventsOnlyMine} onCheckedChange={(v) => update({ eventsOnlyMine: v })} aria-label="Nur meine Termine" />
                Nur meine Termine
              </label>
            </Row>
          )}
          {access.calendar && (
            <Row icon={<Trash2 className="size-[18px]" />} title="Müllabfuhr" description="Am Abend vorher: welche Tonne raus muss" checked={prefs.waste} onChange={(v) => update({ waste: v })}>
              <TimeInput label="Um" value={prefs.wasteTime} onChange={(v) => update({ wasteTime: v })} />
            </Row>
          )}
          <Row icon={<Sunrise className="size-[18px]" />} title="Tagesüberblick" description="Morgens: Termine, Aufgaben und Essen des Tages" checked={prefs.morning} onChange={(v) => update({ morning: v })}>
            <TimeInput label="Um" value={prefs.morningTime} onChange={(v) => update({ morningTime: v })} />
          </Row>
          <Row icon={<CakeSlice className="size-[18px]" />} title="Geburtstage" description="Am Morgen des Geburtstags in der Familie" checked={prefs.birthdays} onChange={(v) => update({ birthdays: v })} />
          {access.documents && (
            <Row
              icon={<FileWarning className="size-[18px]" />}
              title="Fristen & Rechnungen"
              description="7 Tage, 1 Tag vorher und am Tag selbst (aus Dokumente)"
              checked={prefs.deadlines}
              onChange={(v) => update({ deadlines: v })}
            />
          )}
          {access.shopping && (
            <Row icon={<ShoppingCart className="size-[18px]" />} title="Einkaufsliste" description="Wenn jemand anderes etwas hinzufügt (7–21 Uhr)" checked={prefs.shopping} onChange={(v) => update({ shopping: v })} />
          )}
        </ul>
        {(prefs.birthdays || prefs.deadlines) && !prefs.morning && (
          <p className="mt-3 text-[13px] text-fg-subtle">Geburtstage und Fristen kommen zur Uhrzeit des Tagesüberblicks ({prefs.morningTime} Uhr).</p>
        )}
      </div>
    </div>
  );
}
