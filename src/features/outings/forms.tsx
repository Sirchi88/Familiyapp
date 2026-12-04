"use client";

import { useState, useTransition } from "react";
import { Plus, Star, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { parseAmount } from "@/lib/money";
import { cn } from "@/lib/utils";
import { completeOuting, deleteOuting, deletePlace, deleteTemplate, saveOuting, savePlace, saveTemplate } from "./actions";
import type { OutingView, PlaceView, TemplateView } from "./data";
import { PLACE_CATEGORIES, PLACE_CATEGORY_EMOJI, PLACE_CATEGORY_LABELS, PLACE_SETTINGS, SETTING_LABELS, type PlaceCategory, type PlaceSetting } from "./places";

const numOrNull = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : null);

function ConfirmDelete({ label, pending, onConfirm }: { label: string; pending: boolean; onConfirm: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <Button type="button" variant="danger" loading={pending} onClick={onConfirm}>
      Wirklich löschen?
    </Button>
  ) : (
    <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
      <Trash2 className="size-4" aria-hidden /> {label}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Ort
// ---------------------------------------------------------------------------

export function PlaceForm({ place, onDone }: { place?: PlaceView; onDone: (placeId?: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState(place?.name ?? "");
  const [category, setCategory] = useState<PlaceCategory>(place?.category ?? "playground");
  const [setting, setSetting] = useState<PlaceSetting>(place?.setting ?? "outdoor");
  const [address, setAddress] = useState(place?.address ?? "");
  const [website, setWebsite] = useState(place?.website ?? "");
  const [distance, setDistance] = useState(place?.distanceKm?.toString().replace(".", ",") ?? "");
  const [drive, setDrive] = useState(place?.driveMinutes?.toString() ?? "");
  const [minAge, setMinAge] = useState(place?.minAge?.toString() ?? "");
  const [costNote, setCostNote] = useState(place?.costNote ?? "");
  const [openingNote, setOpeningNote] = useState(place?.openingNote ?? "");
  const [notes, setNotes] = useState(place?.notes ?? "");
  const [favorite, setFavorite] = useState(place?.favorite ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d = numOrNull(distance);
    if (d !== null && !(d >= 0)) return setErrors({ distanceKm: "Ungültige Entfernung." });
    start(async () => {
      const res = await savePlace({
        id: place?.id,
        name,
        category,
        setting,
        address,
        website,
        distanceKm: d,
        driveMinutes: numOrNull(drive),
        minAge: numOrNull(minAge),
        costNote,
        openingNote,
        notes,
        favorite,
      });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone(res.placeId);
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label="Name" htmlFor="place-name" error={errors.name}>
        <Input id="place-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Wildpark, Badesee, Indoorspielplatz" autoFocus={!place} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="place-category">
          <Select id="place-category" value={category} onChange={(e) => setCategory(e.target.value as PlaceCategory)}>
            {PLACE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {PLACE_CATEGORY_EMOJI[c]} {PLACE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Drinnen/Draußen" htmlFor="place-setting">
          <Select id="place-setting" value={setting} onChange={(e) => setSetting(e.target.value as PlaceSetting)}>
            {PLACE_SETTINGS.map((s) => (
              <option key={s} value={s}>
                {SETTING_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Adresse" htmlFor="place-address" hint="Für den Link zu Google Maps">
        <Input id="place-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Straße, Ort" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Entfernung" htmlFor="place-distance" hint="km" error={errors.distanceKm}>
          <Input id="place-distance" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value.replace(/[^\d.,]/g, ""))} />
        </Field>
        <Field label="Fahrzeit" htmlFor="place-drive" hint="Minuten" error={errors.driveMinutes}>
          <Input id="place-drive" inputMode="numeric" value={drive} onChange={(e) => setDrive(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </Field>
        <Field label="Ab Alter" htmlFor="place-age" hint="Jahre" error={errors.minAge}>
          <Input id="place-age" inputMode="numeric" value={minAge} onChange={(e) => setMinAge(e.target.value.replace(/\D/g, "").slice(0, 2))} />
        </Field>
      </div>
      <p className="-mt-2 text-[12px] text-fg-subtle">Entfernung, Fahrzeit, Preise und Öffnungszeiten trägst du selbst ein – die App rät nichts.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Preise" htmlFor="place-cost" error={errors.costNote}>
          <Input id="place-cost" value={costNote} onChange={(e) => setCostNote(e.target.value)} placeholder="z. B. Kinder unter 3 frei" />
        </Field>
        <Field label="Öffnungszeiten" htmlFor="place-opening" error={errors.openingNote}>
          <Input id="place-opening" value={openingNote} onChange={(e) => setOpeningNote(e.target.value)} placeholder="z. B. Apr–Okt täglich" />
        </Field>
      </div>
      <Field label="Webseite" htmlFor="place-website" error={errors.website}>
        <Input id="place-website" type="url" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://…" />
      </Field>
      <Field label="Notizen" htmlFor="place-notes">
        <Textarea id="place-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="z. B. Parken hinten, Kiosk, Wickelraum" />
      </Field>
      <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
        <span className="flex items-center gap-2 text-[15px] font-medium">
          <Star className="size-4 text-warning" aria-hidden /> Lieblingsort
        </span>
        <Switch checked={favorite} onCheckedChange={setFavorite} aria-label="Lieblingsort" />
      </label>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {place ? (
          <ConfirmDelete
            label="Löschen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deletePlace(place.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gelöscht");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {place ? "Speichern" : "Ort speichern"}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Ausflug
// ---------------------------------------------------------------------------

export function OutingForm({
  outing,
  places,
  initialPlaceId,
  initialDate,
  onDone,
}: {
  outing?: OutingView;
  places: PlaceView[];
  initialPlaceId?: string;
  initialDate?: string;
  onDone: (outingId?: string) => void;
}) {
  const toast = useToast();
  const { members, permissions } = useFamily();
  const canCalendar = hasAccess(permissions.calendar, "write");
  const [status, setStatus] = useState<"planned" | "idea">(outing?.status === "idea" ? "idea" : "planned");
  const [placeId, setPlaceId] = useState(outing?.placeId ?? initialPlaceId ?? "");
  const [title, setTitle] = useState(outing && outing.placeId ? (places.find((p) => p.id === outing.placeId)?.name === outing.title ? "" : outing.title) : (outing?.title ?? ""));
  const [date, setDate] = useState(outing?.date ?? initialDate ?? "");
  const [startTime, setStartTime] = useState(outing?.startTime ?? "");
  const [endTime, setEndTime] = useState(outing?.endTime ?? "");
  const [participants, setParticipants] = useState<string[]>(outing?.participantIds ?? []);
  const [notes, setNotes] = useState(outing?.notes ?? "");
  const [calendar, setCalendar] = useState(outing ? Boolean(outing.calendarEventId) : canCalendar);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const active = members.filter((m) => m.isActive);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveOuting({
        id: outing?.id,
        placeId: placeId || null,
        title,
        date: date || null,
        startTime: startTime || null,
        endTime: endTime || null,
        status,
        participantIds: participants,
        notes,
        addToCalendar: status === "planned" && calendar,
      });
      if (res.ok) {
        toast(res.message ?? "Gespeichert");
        onDone(res.outingId);
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Status">
        {(["planned", "idea"] as const).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)} className={cn("h-9 rounded-md text-sm font-medium text-fg-muted", status === s && "bg-surface text-fg shadow-card")}>
            {s === "planned" ? "Mit Datum planen" : "Als Idee merken"}
          </button>
        ))}
      </div>
      <Field label="Ziel" htmlFor="outing-place" hint={places.length === 0 ? "Noch keine Orte gespeichert – du kannst auch nur einen Titel eingeben." : undefined}>
        <Select id="outing-place" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
          <option value="">Ohne gespeicherten Ort</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {PLACE_CATEGORY_EMOJI[p.category]} {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={placeId ? "Titel (optional)" : "Titel"} htmlFor="outing-title" error={errors.title}>
        <Input id="outing-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeId ? "Standard: Name des Orts" : "z. B. Radtour zum Weiher"} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Datum" htmlFor="outing-date" error={errors.date} className="col-span-2 sm:col-span-1">
          <Input id="outing-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Von" htmlFor="outing-start" error={errors.startTime}>
          <Input id="outing-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </Field>
        <Field label="Bis" htmlFor="outing-end" error={errors.endTime}>
          <Input id="outing-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </Field>
      </div>
      {active.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Wer kommt mit?</legend>
          <div className="flex flex-wrap gap-2">
            {active.map((m) => {
              const on = participants.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setParticipants((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))}
                  className={cn("inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium", on ? "text-white" : "bg-surface-2 text-fg-muted")}
                  style={on ? { backgroundColor: m.color } : undefined}
                >
                  {!on && <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} aria-hidden />}
                  {m.displayName}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <Field label="Notizen" htmlFor="outing-notes">
        <Textarea id="outing-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {status === "planned" && canCalendar && (
        <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <span>
            <span className="block text-[15px] font-medium">Im Familienkalender eintragen</span>
            <span className="block text-[13px] text-fg-muted">Änderungen am Ausflug werden übernommen.</span>
          </span>
          <Switch checked={calendar} onCheckedChange={setCalendar} aria-label="Im Familienkalender eintragen" />
        </label>
      )}
      {!outing && <p className="text-[12px] text-fg-subtle">Packlisten-Vorlagen mit „automatisch übernehmen“ werden direkt hinzugefügt.</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {outing ? (
          <ConfirmDelete
            label="Löschen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deleteOuting(outing.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gelöscht");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {outing ? "Speichern" : status === "idea" ? "Idee merken" : "Ausflug planen"}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Erlebt: Bewertung, Erinnerung, Kosten
// ---------------------------------------------------------------------------

export function CompleteForm({ outing, onDone }: { outing: OutingView; onDone: () => void }) {
  const toast = useToast();
  const { permissions } = useFamily();
  const canFinance = hasAccess(permissions.finance, "write") && !outing.transactionId;
  const [rating, setRating] = useState<number | null>(outing.rating);
  const [memory, setMemory] = useState(outing.memory ?? "");
  const [cost, setCost] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const value = cost.trim() ? parseAmount(cost) : null;
        if (cost.trim() && (value === null || value <= 0)) return setError("Bitte einen gültigen Betrag eingeben.");
        start(async () => {
          const res = await completeOuting({ id: outing.id, rating, memory, cost: value });
          if (res.ok) {
            toast(res.message ?? "Gespeichert");
            onDone();
          } else setError(res.error);
        });
      }}
    >
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Wie war’s?</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Bewertung">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} von 5 Sternen`} onClick={() => setRating(rating === n ? null : n)} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-2">
              <Star className={cn("size-7", rating !== null && n <= rating ? "fill-warning text-warning" : "text-border-strong")} aria-hidden />
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Erinnerung" htmlFor="complete-memory">
        <Textarea id="complete-memory" rows={3} value={memory} onChange={(e) => setMemory(e.target.value)} placeholder="Was war besonders schön? Was nehmen wir nächstes Mal mit?" />
      </Field>
      {canFinance && (
        <Field label="Kosten ins Haushaltsbuch (optional)" htmlFor="complete-cost" hint="Wird als Ausgabe „Freizeit & Ausflüge“ gebucht.">
          <div className="relative">
            <Input id="complete-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" className="pr-8 tabular-nums" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden>
              €
            </span>
          </div>
        </Field>
      )}
      {error && (
        <p className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" loading={pending}>
        Als erlebt speichern
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Packlisten-Vorlage
// ---------------------------------------------------------------------------

export function TemplateForm({ template, onDone }: { template?: TemplateView; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(template?.name ?? "");
  const [autoApply, setAutoApply] = useState(template?.autoApply ?? false);
  const [items, setItems] = useState<string[]>(template?.items ?? []);
  const [entry, setEntry] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const add = () => {
    const names = entry.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    setItems((prev) => [...prev, ...names.filter((n) => !prev.some((p) => p.toLowerCase() === n.toLowerCase()))]);
    setEntry("");
  };

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveTemplate({ id: template?.id, name, autoApply, items });
          if (res.ok) {
            toast(res.message ?? "Gespeichert");
            onDone();
          } else setError(res.fieldErrors?.name ?? res.error);
        });
      }}
    >
      <Field label="Name" htmlFor="template-name" error={error}>
        <Input id="template-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Spielplatz, Winterausflug" />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">Inhalt ({items.length})</legend>
        {items.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {items.map((i) => (
              <li key={i} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 pl-3 pr-1 text-[14px]">
                {i}
                <button type="button" aria-label={`${i} entfernen`} className="inline-flex size-6 items-center justify-center rounded-full text-fg-muted hover:bg-surface-3" onClick={() => setItems((p) => p.filter((x) => x !== i))}>
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            aria-label="Eintrag hinzufügen"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder="z. B. Sonnencreme (mehrere mit Komma)"
          />
          <Button type="button" variant="outline" onClick={add} aria-label="Eintrag übernehmen">
            <Plus className="size-4" aria-hidden />
          </Button>
        </div>
      </fieldset>
      <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
        <span>
          <span className="block text-[15px] font-medium">Automatisch übernehmen</span>
          <span className="block text-[13px] text-fg-muted">Bei jedem neuen Ausflug direkt auf die Packliste.</span>
        </span>
        <Switch checked={autoApply} onCheckedChange={setAutoApply} aria-label="Automatisch übernehmen" />
      </label>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {template ? (
          <ConfirmDelete
            label="Löschen"
            pending={pending}
            onConfirm={() =>
              start(async () => {
                const res = await deleteTemplate(template.id);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gelöscht");
                  onDone();
                }
              })
            }
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {template ? "Speichern" : "Vorlage anlegen"}
        </Button>
      </div>
    </form>
  );
}
