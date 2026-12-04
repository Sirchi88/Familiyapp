"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, CalendarCheck, Check, ExternalLink, Navigation, Pencil, PartyPopper, Plus, RotateCcw, Star, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import type { WeatherDay } from "@/lib/weather/open-meteo";
import { dayLabel } from "@/features/calendar/view-utils";
import { WeatherIcon } from "@/features/dashboard/tiles/weather-icon";
import { addPackingItems, applyTemplate, deletePackingItem, setOutingStatus, togglePacked } from "./actions";
import type { OutingView, PackingItemView, PlaceView, TemplateView } from "./data";
import { CompleteForm, OutingForm } from "./forms";
import { FIT_LABELS } from "./outings-page";
import { PLACE_CATEGORY_EMOJI, SETTING_LABELS, mapsRouteUrl, mapsSearchUrl } from "./places";
import { weatherFit, weatherHint } from "./weather-advice";

const STATUS_LABEL = { idea: "Idee", planned: "Geplant", done: "Erlebt", cancelled: "Abgesagt" } as const;

export function OutingDetail({
  outing,
  items,
  place,
  places,
  templates,
  weather,
}: {
  outing: OutingView;
  items: PackingItemView[];
  place: PlaceView | null;
  places: PlaceView[];
  templates: TemplateView[];
  weather: WeatherDay | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const { members, permissions } = useFamily();
  const canWrite = hasAccess(permissions.trips, "write");
  const [sheet, setSheet] = useState<"edit" | "complete" | null>(null);
  const [pending, start] = useTransition();
  const participants = members.filter((m) => outing.participantIds.includes(m.id));
  const hint = weather ? weatherHint(weather, place?.setting ?? null) : null;

  const status = (s: "planned" | "cancelled") =>
    start(async () => {
      const res = await setOutingStatus(outing.id, s);
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Gespeichert");
        router.refresh();
      }
    });

  return (
    <div className="grid gap-4">
      <Link href="/ausfluege" className="-ml-1 inline-flex w-fit items-center gap-1 rounded-md px-1 py-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Ausflüge
      </Link>

      <div className="flex items-start gap-3">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-trips/12 text-2xl" aria-hidden>
          {place ? PLACE_CATEGORY_EMOJI[place.category] : "📍"}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{outing.title}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[15px] text-fg-muted">
            <Badge tone={outing.status === "done" ? "success" : outing.status === "cancelled" ? "neutral" : "info"}>{STATUS_LABEL[outing.status]}</Badge>
            {outing.date ? dayLabel(outing.date, { weekday: "long", day: "numeric", month: "long" }) : "noch ohne Datum"}
            {outing.startTime && `, ${outing.startTime}${outing.endTime ? `–${outing.endTime}` : ""} Uhr`}
          </p>
        </div>
        {canWrite && (
          <Button size="sm" variant="outline" onClick={() => setSheet("edit")} aria-label="Ausflug bearbeiten">
            <Pencil className="size-4" aria-hidden /> <span className="hidden sm:inline">Bearbeiten</span>
          </Button>
        )}
      </div>

      {participants.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Wer kommt mit">
          {participants.map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-3 text-[14px]">
              <Avatar name={m.displayName} color={m.color} size="sm" /> {m.displayName}
            </span>
          ))}
        </div>
      )}

      {canWrite && (outing.status === "planned" || outing.status === "idea") && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button onClick={() => setSheet("complete")}>
            <PartyPopper className="size-4" aria-hidden /> Erlebt
          </Button>
          {outing.status === "planned" && (
            <Button variant="outline" loading={pending} onClick={() => status("cancelled")}>
              <Ban className="size-4" aria-hidden /> Absagen
            </Button>
          )}
        </div>
      )}
      {canWrite && outing.status === "cancelled" && (
        <Button variant="outline" className="w-fit" loading={pending} onClick={() => status("planned")}>
          <RotateCcw className="size-4" aria-hidden /> Wieder planen
        </Button>
      )}

      {outing.status === "done" && (outing.rating !== null || outing.memory) && (
        <Card className="grid gap-2 p-4">
          {outing.rating !== null && (
            <span className="flex" role="img" aria-label={`${outing.rating} von 5 Sternen`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={cn("size-5", n <= outing.rating! ? "fill-warning text-warning" : "text-border-strong")} aria-hidden />
              ))}
            </span>
          )}
          {outing.memory && <p className="whitespace-pre-line text-[15px]">{outing.memory}</p>}
          {outing.transactionId && <p className="text-[12px] text-fg-muted">Kosten sind im Haushaltsbuch erfasst.</p>}
          {canWrite && (
            <Button size="sm" variant="ghost" className="w-fit" onClick={() => setSheet("complete")}>
              Bewertung ändern
            </Button>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="grid content-start gap-4">
          {weather && outing.status !== "done" && (
            <Card className="flex items-center gap-3 px-4 py-3">
              <WeatherIcon icon={weather.icon} className="size-8 shrink-0 text-fg-muted" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">
                  {weather.label}, {Math.round(weather.min)}–{Math.round(weather.max)} °C
                  {weather.precipitationProbability !== null && <span className="font-normal text-fg-muted"> · Regen {weather.precipitationProbability} %</span>}
                </p>
                <p className={cn("text-[13px]", hint ? "font-medium text-warning" : "text-fg-muted")}>{hint ?? FIT_LABELS[weatherFit(weather)].label + " (Vorhersage am Wohnort)"}</p>
              </div>
            </Card>
          )}

          {place && (
            <Card>
              <CardHeader>
                <CardTitle>{place.name}</CardTitle>
                <span className="text-[13px] text-fg-muted">{SETTING_LABELS[place.setting]}</span>
              </CardHeader>
              <CardContent className="grid gap-3">
                {place.address && <p className="text-[14px]">{place.address}</p>}
                <dl className="grid gap-1 text-[14px]">
                  {(place.distanceKm !== null || place.driveMinutes !== null) && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-muted">Anfahrt:</dt>
                      <dd>{[place.distanceKm !== null ? `${String(place.distanceKm).replace(".", ",")} km` : null, place.driveMinutes !== null ? `ca. ${place.driveMinutes} Min.` : null].filter(Boolean).join(", ")}</dd>
                    </div>
                  )}
                  {place.costNote && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-muted">Preise:</dt>
                      <dd>{place.costNote}</dd>
                    </div>
                  )}
                  {place.openingNote && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-muted">Geöffnet:</dt>
                      <dd>{place.openingNote}</dd>
                    </div>
                  )}
                </dl>
                {place.notes && <p className="whitespace-pre-line text-[14px] text-fg-muted">{place.notes}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" asChild>
                    <a href={mapsRouteUrl(place.name, place.address)} target="_blank" rel="noopener noreferrer">
                      <Navigation className="size-4" aria-hidden /> Route
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={mapsSearchUrl(place.name, place.address)} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-4" aria-hidden /> Google Maps
                    </a>
                  </Button>
                  {place.website && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={place.website} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-4" aria-hidden /> Webseite
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-fg-subtle">Öffnet Google Maps bzw. die Webseite in einem neuen Fenster.</p>
              </CardContent>
            </Card>
          )}

          {outing.notes && (
            <Card className="p-4">
              <p className="whitespace-pre-line text-[15px]">{outing.notes}</p>
            </Card>
          )}
          {outing.calendarEventId && (
            <p className="flex items-center gap-1.5 px-1 text-[13px] text-fg-muted">
              <CalendarCheck className="size-4" aria-hidden /> Steht im Familienkalender
            </p>
          )}
        </div>

        <PackingList outingId={outing.id} items={items} templates={templates} canWrite={canWrite} />
      </div>

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet === "edit" && (
          <SheetContent title="Ausflug bearbeiten">
            <OutingForm
              outing={outing}
              places={places}
              onDone={(id) => {
                setSheet(null);
                if (id) router.refresh();
                else router.push("/ausfluege");
              }}
            />
          </SheetContent>
        )}
        {sheet === "complete" && (
          <SheetContent title="Wie war der Ausflug?">
            <CompleteForm
              outing={outing}
              onDone={() => {
                setSheet(null);
                router.refresh();
              }}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function PackingList({ outingId, items, templates, canWrite }: { outingId: string; items: PackingItemView[]; templates: TemplateView[]; canWrite: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [text, setText] = useState("");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [adding, startAdd] = useTransition();
  const [, startToggle] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (state, change: { id: string; packed?: boolean; removed?: boolean }) =>
    change.removed ? state.filter((i) => i.id !== change.id) : state.map((i) => (i.id === change.id ? { ...i, packed: change.packed ?? i.packed } : i)),
  );
  const packed = optimistic.filter((i) => i.packed).length;
  const sorted = [...optimistic].sort((a, b) => Number(a.packed) - Number(b.packed));

  const run = (fn: () => Promise<{ error?: string; message?: string }>, quiet = false) =>
    startAdd(async () => {
      const res = await fn();
      if (res.error) toast(res.error, "error");
      else if (!quiet && res.message) toast(res.message);
      router.refresh();
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Packliste</CardTitle>
        {optimistic.length > 0 && (
          <span className={cn("text-[13px] font-medium tabular-nums", packed === optimistic.length ? "text-success" : "text-fg-muted")}>
            {packed === optimistic.length ? "Alles eingepackt ✓" : `${packed} von ${optimistic.length} eingepackt`}
          </span>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {optimistic.length > 0 && (
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="h-full rounded-full bg-accent-trips transition-[width]" style={{ width: `${(packed / optimistic.length) * 100}%` }} />
          </div>
        )}
        {canWrite && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const value = text;
              if (!value.trim()) return;
              setText("");
              run(() => addPackingItems(outingId, value));
            }}
          >
            <Input aria-label="Zur Packliste hinzufügen" value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Sandspielzeug (mehrere mit Komma)" />
            <Button type="submit" aria-label="Zur Packliste hinzufügen" loading={adding} className="shrink-0">
              <Plus className="size-4" aria-hidden />
            </Button>
          </form>
        )}
        {optimistic.length === 0 ? (
          <EmptyState icon={Check} title="Packliste ist leer" description={canWrite ? "Füge Sachen hinzu oder übernimm eine Vorlage." : undefined} />
        ) : (
          <ul className="grid gap-0.5">
            {sorted.map((i) => (
              <li key={i.id} className="flex items-center gap-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={i.packed}
                  aria-label={`${i.name} eingepackt`}
                  disabled={!canWrite}
                  onClick={() =>
                    startToggle(async () => {
                      setOptimistic({ id: i.id, packed: !i.packed });
                      const res = await togglePacked(i.id, !i.packed);
                      if (res.error) toast(res.error, "error");
                      router.refresh();
                    })
                  }
                  className="flex min-h-11 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2 disabled:hover:bg-transparent"
                >
                  <span className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-md border-2", i.packed ? "border-accent-trips bg-accent-trips text-white" : "border-border-strong")}>
                    {i.packed && <Check className="size-3.5" aria-hidden />}
                  </span>
                  <span className={cn("text-[15px]", i.packed && "text-fg-muted line-through")}>{i.name}</span>
                </button>
                {canWrite && (
                  <button
                    type="button"
                    aria-label={`${i.name} entfernen`}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-fg-subtle hover:text-danger"
                    onClick={() =>
                      startToggle(async () => {
                        setOptimistic({ id: i.id, removed: true });
                        const res = await deletePackingItem(i.id);
                        if (res.error) toast(res.error, "error");
                        router.refresh();
                      })
                    }
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canWrite && templates.length > 0 && (
          <div className="flex gap-2 border-t border-border pt-3">
            <Select aria-label="Vorlage" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Button type="button" variant="outline" className="shrink-0" disabled={!templateId} loading={adding} onClick={() => run(() => applyTemplate(outingId, templateId))}>
              Vorlage übernehmen
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
