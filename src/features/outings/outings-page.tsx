"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, CloudOff, ExternalLink, Lightbulb, Luggage, MapPin, Pencil, Plus, Search, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { FilterChips, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import type { WeatherDay } from "@/lib/weather/open-meteo";
import { dayLabel } from "@/features/calendar/view-utils";
import { WeatherIcon } from "@/features/dashboard/tiles/weather-icon";
import { togglePlaceFavorite } from "./actions";
import type { OutingView, PlaceView, TemplateView } from "./data";
import { OutingForm, PlaceForm, TemplateForm } from "./forms";
import { PLACE_CATEGORY_EMOJI, PLACE_CATEGORY_LABELS, SETTING_LABELS, mapsSearchUrl } from "./places";
import { rankPlacesForWeather, weatherFit, weatherHint, type WeatherFit } from "./weather-advice";

export type OutingsTab = "planen" | "orte" | "erlebt" | "packlisten";

type SheetState =
  | { mode: "outing"; placeId?: string; date?: string }
  | { mode: "place"; place?: PlaceView }
  | { mode: "template"; template?: TemplateView }
  | null;

interface Props {
  tab: OutingsTab;
  today: string;
  places: PlaceView[];
  outings: OutingView[];
  templates: TemplateView[];
  forecast: { location: string | null; days: WeatherDay[] } | null;
  hasLocation: boolean;
}

export const FIT_LABELS: Record<WeatherFit, { label: string; tone: "success" | "warning" | "danger" }> = {
  good: { label: "Gut für draußen", tone: "success" },
  mixed: { label: "Wechselhaft", tone: "warning" },
  bad: { label: "Eher drinnen", tone: "danger" },
};

export function OutingsPage({ tab, today, places, outings, templates, forecast, hasLocation }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { permissions } = useFamily();
  const canWrite = hasAccess(permissions.trips, "write");
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = (outingId?: string) => {
    setSheet(null);
    if (outingId) router.push(`/ausfluege/${outingId}`);
    else router.refresh();
  };

  const upcoming = outings.filter((o) => o.status === "planned" && o.date !== null && o.date >= today);

  return (
    <div>
      <PageHeader
        title="Ausflüge"
        description="Tagesausflüge in der Umgebung"
        actions={
          canWrite &&
          (tab === "orte" ? (
            <Button size="sm" onClick={() => setSheet({ mode: "place" })}>
              <Plus className="size-4" aria-hidden /> Ort
            </Button>
          ) : tab === "packlisten" ? (
            <Button size="sm" onClick={() => setSheet({ mode: "template" })}>
              <Plus className="size-4" aria-hidden /> Vorlage
            </Button>
          ) : (
            <Button size="sm" onClick={() => setSheet({ mode: "outing" })}>
              <Plus className="size-4" aria-hidden /> Ausflug
            </Button>
          ))
        }
      />
      <SegmentedTabs
        value={tab}
        onChange={(t) => router.push(`${pathname}?tab=${t}`, { scroll: false })}
        tabs={[
          { value: "planen", label: "Planen", count: upcoming.length },
          { value: "orte", label: "Orte", count: places.length },
          { value: "erlebt", label: "Erlebt" },
          { value: "packlisten", label: "Packlisten" },
        ]}
      />

      {tab === "planen" && <PlanTab today={today} places={places} outings={outings} forecast={forecast} hasLocation={hasLocation} canWrite={canWrite} onSheet={setSheet} />}
      {tab === "orte" && <PlacesTab places={places} canWrite={canWrite} onSheet={setSheet} />}
      {tab === "erlebt" && <DoneTab outings={outings} places={places} />}
      {tab === "packlisten" && <TemplatesTab templates={templates} canWrite={canWrite} onSheet={setSheet} />}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "outing" && (
          <SheetContent title="Ausflug planen">
            <OutingForm places={places} initialPlaceId={sheet.placeId} initialDate={sheet.date} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "place" && (
          <SheetContent title={sheet.place ? "Ort bearbeiten" : "Neuer Ort"} description={sheet.place ? undefined : "Ein Ziel, das ihr euch merken wollt."}>
            <PlaceForm place={sheet.place} onDone={() => close()} />
          </SheetContent>
        )}
        {sheet?.mode === "template" && (
          <SheetContent title={sheet.template ? "Vorlage bearbeiten" : "Neue Packlisten-Vorlage"}>
            <TemplateForm template={sheet.template} onDone={() => close()} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Planen: Wetter, passende Ideen, geplante Ausflüge
// ---------------------------------------------------------------------------

function PlanTab({
  today,
  places,
  outings,
  forecast,
  hasLocation,
  canWrite,
  onSheet,
}: {
  today: string;
  places: PlaceView[];
  outings: OutingView[];
  forecast: Props["forecast"];
  hasLocation: boolean;
  canWrite: boolean;
  onSheet: (s: SheetState) => void;
}) {
  const days = forecast?.days ?? [];
  // Vorauswahl: nächster Samstag/Sonntag in der Vorhersage, sonst heute
  const weekend = days.find((d) => [0, 6].includes(new Date(`${d.date}T12:00:00Z`).getUTCDay()));
  const [selected, setSelected] = useState<string | null>(weekend?.date ?? days[0]?.date ?? null);
  const day = days.find((d) => d.date === selected) ?? null;
  const fit = day ? weatherFit(day) : null;
  const ideas = fit ? rankPlacesForWeather(places, fit).slice(0, 4) : [];
  const placeById = new Map(places.map((p) => [p.id, p]));
  const forecastBy = new Map(days.map((d) => [d.date, d]));

  const upcoming = outings.filter((o) => o.status === "planned" && o.date !== null && o.date >= today).sort((a, b) => a.date!.localeCompare(b.date!));
  const ideaOutings = outings.filter((o) => o.status === "idea");
  const overdue = outings.filter((o) => o.status === "planned" && o.date !== null && o.date < today);

  return (
    <div className="grid gap-4">
      {forecast && days.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Wetter {forecast.location ? `in ${forecast.location}` : "am Wohnort"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="radiogroup" aria-label="Tag auswählen">
              {days.map((d) => {
                const f = weatherFit(d);
                return (
                  <button
                    key={d.date}
                    type="button"
                    role="radio"
                    aria-checked={selected === d.date}
                    aria-label={`${dayLabel(d.date)}: ${d.label}, ${Math.round(d.max)} Grad, ${FIT_LABELS[f].label}`}
                    onClick={() => setSelected(d.date)}
                    className={cn("flex w-[4.25rem] shrink-0 flex-col items-center gap-1 rounded-lg border px-1 py-2", selected === d.date ? "border-accent-trips bg-accent-trips/10" : "border-border")}
                  >
                    <span className="text-[12px] font-medium text-fg-muted">{d.date === today ? "Heute" : dayLabel(d.date, { weekday: "short" })}</span>
                    <WeatherIcon icon={d.icon} className="size-6 text-fg-muted" />
                    <span className="text-[14px] font-semibold tabular-nums">{Math.round(d.max)}°</span>
                    <span className={cn("h-1 w-6 rounded-full", f === "good" ? "bg-success" : f === "mixed" ? "bg-warning" : "bg-danger")} aria-hidden />
                  </button>
                );
              })}
            </div>
            {day && fit && (
              <div className="grid gap-3">
                <p className="flex flex-wrap items-center gap-2 text-[14px]">
                  <span className="font-medium">{dayLabel(day.date)}:</span> {day.label}, {Math.round(day.min)}–{Math.round(day.max)} °C
                  {day.precipitationProbability !== null && <span className="text-fg-muted">· Regen {day.precipitationProbability} %</span>}
                  <Badge tone={FIT_LABELS[fit].tone}>{FIT_LABELS[fit].label}</Badge>
                </p>
                {places.length === 0 ? (
                  <p className="text-sm text-fg-muted">Speichert unter „Orte“ eure Lieblingsziele – dann schlägt die App passend zum Wetter welche vor.</p>
                ) : ideas.length === 0 ? (
                  <p className="text-sm text-fg-muted">Keiner eurer Orte ist bei diesem Wetter passend. Legt auch Ziele für drinnen an.</p>
                ) : (
                  <div>
                    <p className="mb-2 text-[13px] font-medium text-fg-muted">Passt zu diesem Wetter</p>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {ideas.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2">
                          <span className="text-xl" aria-hidden>
                            {PLACE_CATEGORY_EMOJI[p.category]}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium">{p.name}</span>
                            <span className="block truncate text-[12px] text-fg-muted">{[SETTING_LABELS[p.setting], p.driveMinutes !== null ? `${p.driveMinutes} Min. Fahrt` : null].filter(Boolean).join(" · ")}</span>
                          </span>
                          {canWrite && (
                            <Button size="sm" variant="outline" onClick={() => onSheet({ mode: "outing", placeId: p.id, date: day.date })} aria-label={`${p.name} am ${dayLabel(day.date)} planen`}>
                              Planen
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <p className="text-[11px] text-fg-subtle">Wetterdaten: Open-Meteo, Vorhersage für den Wohnort – am Ausflugsziel kann es abweichen.</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="flex items-center gap-3 px-4 py-3">
          <CloudOff className="size-5 shrink-0 text-fg-muted" aria-hidden />
          <p className="min-w-0 flex-1 text-[14px] text-fg-muted">
            {hasLocation ? "Wetterdaten sind gerade nicht erreichbar." : "Für Wettertipps zu Ausflügen den Wohnort festlegen."}
          </p>
          {!hasLocation && (
            <Button size="sm" variant="ghost" asChild>
              <Link href="/einstellungen#wohnort">Wohnort festlegen</Link>
            </Button>
          )}
        </Card>
      )}

      {overdue.length > 0 && (
        <OutingSection title="Wie war’s?" description="Diese Ausflüge liegen schon zurück." outings={overdue} placeById={placeById} forecastBy={forecastBy} />
      )}

      {upcoming.length === 0 && ideaOutings.length === 0 && overdue.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="Noch kein Ausflug geplant"
            description="Plane einen Ausflug mit Datum oder merke dir eine Idee für später. Die Packliste wird gleich mit angelegt."
            action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "outing" })}>Ausflug planen</Button>}
          />
        </Card>
      ) : (
        <>
          {upcoming.length > 0 && <OutingSection title="Geplant" outings={upcoming} placeById={placeById} forecastBy={forecastBy} />}
          {ideaOutings.length > 0 && <OutingSection title="Ideen für später" outings={ideaOutings} placeById={placeById} forecastBy={forecastBy} />}
        </>
      )}
    </div>
  );
}

function OutingSection({
  title,
  description,
  outings,
  placeById,
  forecastBy,
}: {
  title: string;
  description?: string;
  outings: OutingView[];
  placeById: Map<string, PlaceView>;
  forecastBy: Map<string, WeatherDay>;
}) {
  return (
    <section aria-label={title}>
      <h2 className="mb-1.5 px-1 text-[13px] font-medium text-fg-muted">
        {title}
        {description && <span className="font-normal"> – {description}</span>}
      </h2>
      <Card className="divide-y divide-border">
        {outings.map((o) => {
          const place = o.placeId ? placeById.get(o.placeId) : undefined;
          const w = o.date ? forecastBy.get(o.date) : undefined;
          const hint = w ? weatherHint(w, place?.setting ?? null) : null;
          return (
            <Link key={o.id} href={`/ausfluege/${o.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-trips/12 text-xl" aria-hidden>
                {place ? PLACE_CATEGORY_EMOJI[place.category] : o.status === "idea" ? "💡" : "📍"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{o.title}</span>
                <span className="block truncate text-[12px] text-fg-muted">
                  {[
                    o.date ? dayLabel(o.date, { weekday: "short", day: "numeric", month: "short" }) + (o.startTime ? `, ${o.startTime} Uhr` : "") : "ohne Datum",
                    o.packTotal > 0 ? `Gepackt ${o.packed}/${o.packTotal}` : null,
                    o.calendarEventId ? "im Kalender" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {hint && <span className="mt-0.5 block truncate text-[12px] font-medium text-warning">{hint}</span>}
              </span>
              {w && <WeatherIcon icon={w.icon} className="size-5 shrink-0 text-fg-muted" />}
              <ChevronRight className="size-4 shrink-0 text-fg-subtle" aria-hidden />
            </Link>
          );
        })}
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Orte
// ---------------------------------------------------------------------------

function PlacesTab({ places, canWrite, onSheet }: { places: PlaceView[]; canWrite: boolean; onSheet: (s: SheetState) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "favorites" | "indoor" | "outdoor">("all");
  const [query, setQuery] = useState("");
  const [, start] = useTransition();
  const q = query.trim().toLowerCase();
  const list = places.filter(
    (p) =>
      (filter === "all" || (filter === "favorites" ? p.favorite : filter === "indoor" ? p.setting !== "outdoor" : p.setting !== "indoor")) &&
      (!q || [p.name, p.address ?? "", p.notes ?? "", PLACE_CATEGORY_LABELS[p.category]].some((s) => s.toLowerCase().includes(q))),
  );

  if (places.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={MapPin}
          title="Noch keine Orte gespeichert"
          description="Spielplätze, Badeseen, Wildparks, Indoor-Spielplätze … Speichert eure Ziele in der Umgebung mit Adresse für Google Maps."
          action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "place" })}>Ersten Ort speichern</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <Input aria-label="Orte durchsuchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" />
      </div>
      <FilterChips
        label="Orte filtern"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "Alle" },
          { value: "favorites", label: "★ Favoriten" },
          { value: "outdoor", label: "Draußen" },
          { value: "indoor", label: "Drinnen" },
        ]}
      />
      {list.length === 0 && <p className="py-6 text-center text-sm text-fg-muted">Keine passenden Orte.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((p) => (
          <Card key={p.id} className="grid gap-2 p-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-trips/12 text-xl" aria-hidden>
                {PLACE_CATEGORY_EMOJI[p.category]}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[16px] font-semibold">{p.name}</h3>
                <p className="truncate text-[13px] text-fg-muted">
                  {[PLACE_CATEGORY_LABELS[p.category], SETTING_LABELS[p.setting], p.minAge !== null ? `ab ${p.minAge} J.` : null].filter(Boolean).join(" · ")}
                </p>
              </div>
              {canWrite ? (
                <button
                  type="button"
                  aria-pressed={p.favorite}
                  aria-label={p.favorite ? `${p.name} ist Lieblingsort` : `${p.name} als Lieblingsort markieren`}
                  className="-mr-2 -mt-1 inline-flex size-10 items-center justify-center rounded-full hover:bg-surface-2"
                  onClick={() =>
                    start(async () => {
                      const res = await togglePlaceFavorite(p.id, !p.favorite);
                      if (res.error) toast(res.error, "error");
                      router.refresh();
                    })
                  }
                >
                  <Star className={cn("size-5", p.favorite ? "fill-warning text-warning" : "text-fg-subtle")} aria-hidden />
                </button>
              ) : (
                p.favorite && <Star className="size-5 fill-warning text-warning" aria-label="Lieblingsort" />
              )}
            </div>
            {(p.distanceKm !== null || p.driveMinutes !== null || p.costNote || p.openingNote) && (
              <dl className="grid gap-0.5 text-[13px]">
                {(p.distanceKm !== null || p.driveMinutes !== null) && (
                  <div className="flex gap-1.5">
                    <dt className="text-fg-muted">Anfahrt:</dt>
                    <dd>{[p.distanceKm !== null ? `${String(p.distanceKm).replace(".", ",")} km` : null, p.driveMinutes !== null ? `${p.driveMinutes} Min.` : null].filter(Boolean).join(", ")}</dd>
                  </div>
                )}
                {p.costNote && (
                  <div className="flex gap-1.5">
                    <dt className="text-fg-muted">Preise:</dt>
                    <dd className="truncate">{p.costNote}</dd>
                  </div>
                )}
                {p.openingNote && (
                  <div className="flex gap-1.5">
                    <dt className="text-fg-muted">Geöffnet:</dt>
                    <dd className="truncate">{p.openingNote}</dd>
                  </div>
                )}
              </dl>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" asChild>
                <a href={mapsSearchUrl(p.name, p.address)} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} in Google Maps öffnen (externe Seite)`}>
                  <ExternalLink className="size-4" aria-hidden /> Google Maps
                </a>
              </Button>
              {canWrite && (
                <>
                  <Button size="sm" variant="outline" onClick={() => onSheet({ mode: "outing", placeId: p.id })}>
                    <CalendarDays className="size-4" aria-hidden /> Planen
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onSheet({ mode: "place", place: p })} aria-label={`${p.name} bearbeiten`}>
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                </>
              )}
            </div>
          </Card>
        ))}
      </div>
      <p className="px-1 text-[12px] text-fg-subtle">Angaben zu Anfahrt, Preisen und Öffnungszeiten sind eure eigenen Notizen – vor dem Losfahren am besten kurz auf der Webseite prüfen.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Erlebt
// ---------------------------------------------------------------------------

function DoneTab({ outings, places }: { outings: OutingView[]; places: PlaceView[] }) {
  const placeById = new Map(places.map((p) => [p.id, p]));
  const done = outings.filter((o) => o.status === "done").sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const cancelled = outings.filter((o) => o.status === "cancelled");
  if (done.length === 0 && cancelled.length === 0) {
    return (
      <Card>
        <EmptyState icon={Lightbulb} title="Noch nichts erlebt" description="Nach einem Ausflug könnt ihr ihn bewerten und eine Erinnerung festhalten." />
      </Card>
    );
  }
  return (
    <div className="grid gap-3">
      {done.map((o) => {
        const place = o.placeId ? placeById.get(o.placeId) : undefined;
        return (
          <Link key={o.id} href={`/ausfluege/${o.id}`} className="block">
            <Card className="grid gap-1.5 p-4 hover:bg-surface-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-[16px] font-semibold">
                    {place && <span aria-hidden>{PLACE_CATEGORY_EMOJI[place.category]} </span>}
                    {o.title}
                  </h3>
                  <p className="text-[13px] text-fg-muted">{o.date ? dayLabel(o.date, { day: "numeric", month: "long", year: "numeric" }) : ""}</p>
                </div>
                {o.rating !== null && (
                  <span className="flex shrink-0" role="img" aria-label={`${o.rating} von 5 Sternen`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={cn("size-4", n <= o.rating! ? "fill-warning text-warning" : "text-border-strong")} aria-hidden />
                    ))}
                  </span>
                )}
              </div>
              {o.memory && <p className="line-clamp-3 text-[14px] text-fg-muted">„{o.memory}“</p>}
            </Card>
          </Link>
        );
      })}
      {cancelled.length > 0 && (
        <section aria-label="Abgesagt" className="mt-2">
          <h2 className="mb-1.5 px-1 text-[13px] font-medium text-fg-muted">Abgesagt</h2>
          <Card className="divide-y divide-border">
            {cancelled.map((o) => (
              <Link key={o.id} href={`/ausfluege/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-[15px] text-fg-muted hover:bg-surface-2">
                <span className="truncate line-through">{o.title}</span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </Link>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Packlisten-Vorlagen
// ---------------------------------------------------------------------------

function TemplatesTab({ templates, canWrite, onSheet }: { templates: TemplateView[]; canWrite: boolean; onSheet: (s: SheetState) => void }) {
  if (templates.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Luggage}
          title="Keine Vorlagen"
          description="Vorlagen sind wiederkehrende Packlisten, z. B. für Schwimmbad oder Wandern."
          action={canWrite && <Button size="sm" onClick={() => onSheet({ mode: "template" })}>Vorlage anlegen</Button>}
        />
      </Card>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="px-1 text-[13px] text-fg-muted">Vorlagen mit „automatisch“ landen bei jedem neuen Ausflug auf der Packliste, die anderen fügst du im Ausflug per Klick hinzu.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {templates.map((t) => {
          const body = (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="truncate text-[16px] font-semibold">{t.name}</h3>
                {t.autoApply ? <Badge tone="info">automatisch</Badge> : <Badge>bei Bedarf</Badge>}
              </div>
              <p className="line-clamp-2 text-[13px] text-fg-muted">{t.items.length ? t.items.join(" · ") : "Noch leer"}</p>
            </>
          );
          return canWrite ? (
            <button key={t.id} type="button" className="grid gap-1.5 rounded-xl border border-border bg-surface p-4 text-left shadow-card hover:bg-surface-2" onClick={() => onSheet({ mode: "template", template: t })} aria-label={`Vorlage ${t.name} bearbeiten`}>
              {body}
            </button>
          ) : (
            <Card key={t.id} className="grid gap-1.5 p-4">
              {body}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
