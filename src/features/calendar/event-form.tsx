"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { MemberPicker, MemberSelect } from "@/components/shared/member-picker";
import { RecurrenceField } from "@/components/shared/recurrence-field";
import { useFamily } from "@/components/layout/family-provider";
import { cn } from "@/lib/utils";
import { saveEvent, type SaveEventResult } from "./actions";
import type { CalendarCategory } from "./data";
import { dayLabel } from "./view-utils";

export interface EventFormValues {
  id?: string;
  scope: "single" | "all";
  occurrenceDate?: string;
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  categoryId: string | null;
  memberIds: string[];
  recurrenceRule: string | null;
  reminderMinutes: number[];
  dropoffMemberId: string | null;
  pickupMemberId: string | null;
}

const REMINDERS: [number, string][] = [
  [0, "Zum Beginn"],
  [15, "15 Minuten vorher"],
  [60, "1 Stunde vorher"],
  [1440, "1 Tag vorher"],
  [10080, "1 Woche vorher"],
];

function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function EventForm({
  initial,
  categories,
  isSeriesOccurrence,
  onSaved,
}: {
  initial: EventFormValues;
  categories: CalendarCategory[];
  isSeriesOccurrence: boolean;
  onSaved: (eventId: string, title: string, description: string) => void;
}) {
  const toast = useToast();
  const { members } = useFamily();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<SaveEventResult>({});
  const [more, setMore] = useState(Boolean(initial.description || initial.dropoffMemberId || initial.pickupMemberId || initial.reminderMinutes.length));
  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    if (result.conflicts) setResult({});
  };

  const submit = (ignoreConflicts = false) =>
    start(async () => {
      const res = await saveEvent({ ...v, ignoreConflicts });
      setResult(res);
      if (res.ok && res.eventId) {
        toast(res.message ?? "Gespeichert");
        onSaved(res.eventId, v.title, v.description);
      } else if (res.error && !res.fieldErrors) {
        toast(res.error, "error");
      }
    });

  const memberName = (id: string) => members.find((m) => m.id === id)?.displayName ?? "";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="grid gap-4"
      noValidate
    >
      {isSeriesOccurrence && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Änderung gilt für">
          {(
            [
              ["single", "Nur dieser Termin"],
              ["all", "Ganze Serie"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={v.scope === key}
              onClick={() => set("scope", key)}
              className={cn("h-9 rounded-md text-sm font-medium text-fg-muted", v.scope === key && "bg-surface text-fg shadow-card")}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <Field label="Titel" htmlFor="ev-title" error={result.fieldErrors?.title}>
        <Input id="ev-title" value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="z. B. Kinderarzt U9" autoFocus={!v.id} />
      </Field>

      <div className="flex items-center justify-between rounded-lg bg-surface-2/60 px-3 py-2">
        <label htmlFor="ev-allday" className="text-[15px]">
          Ganztägig
        </label>
        <Switch id="ev-allday" checked={v.allDay} onCheckedChange={(c) => set("allDay", c)} />
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Field label="Beginn" htmlFor="ev-start-date">
          <Input
            id="ev-start-date"
            type="date"
            value={v.startDate}
            onChange={(e) => {
              const startDate = e.target.value;
              if (!startDate) return;
              setV((p) => ({ ...p, startDate, endDate: p.endDate < startDate ? startDate : p.endDate }));
            }}
          />
        </Field>
        {!v.allDay && (
          <Field label="Uhrzeit" htmlFor="ev-start-time">
            <Input
              id="ev-start-time"
              type="time"
              value={v.startTime}
              className="w-28"
              onChange={(e) => {
                const startTime = e.target.value;
                if (!startTime) return;
                setV((p) => ({ ...p, startTime, endTime: p.endDate === p.startDate && p.endTime <= startTime ? addMinutes(startTime, 60) : p.endTime }));
              }}
            />
          </Field>
        )}
        <Field label="Ende" htmlFor="ev-end-date" error={result.fieldErrors?.endDate}>
          <Input id="ev-end-date" type="date" value={v.endDate} min={v.startDate} onChange={(e) => e.target.value && set("endDate", e.target.value)} />
        </Field>
        {!v.allDay && (
          <Field label="Uhrzeit" htmlFor="ev-end-time">
            <Input id="ev-end-time" type="time" value={v.endTime} className="w-28" onChange={(e) => e.target.value && set("endTime", e.target.value)} />
          </Field>
        )}
      </div>

      <Field label="Wer ist dabei?" htmlFor="ev-members">
        <MemberPicker value={v.memberIds} onChange={(ids) => set("memberIds", ids)} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kategorie" htmlFor="ev-category">
          <Select id="ev-category" value={v.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}>
            <option value="">Keine</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ort" htmlFor="ev-location">
          <Input id="ev-location" value={v.location} onChange={(e) => set("location", e.target.value)} placeholder="Optional" />
        </Field>
      </div>

      {(!isSeriesOccurrence || v.scope === "all") && (
        <Field label="Wiederholung" htmlFor="ev-recurrence">
          <RecurrenceField id="ev-recurrence" value={v.recurrenceRule} onChange={(r) => set("recurrenceRule", r)} startDate={v.startDate} />
        </Field>
      )}

      <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-sm font-medium text-fg-muted" aria-expanded={more}>
        <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} aria-hidden />
        Bringen & Abholen, Erinnerung, Notizen
      </button>

      {more && (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Wer bringt?" htmlFor="ev-dropoff">
              <MemberSelect id="ev-dropoff" value={v.dropoffMemberId} onChange={(id) => set("dropoffMemberId", id)} />
            </Field>
            <Field label="Wer holt ab?" htmlFor="ev-pickup">
              <MemberSelect id="ev-pickup" value={v.pickupMemberId} onChange={(id) => set("pickupMemberId", id)} />
            </Field>
          </div>
          <Field label="Erinnerung" htmlFor="ev-reminder" hint="Push-Benachrichtigungen werden in Phase 8 aktiviert; die Einstellung wird bereits gespeichert.">
            <Select
              id="ev-reminder"
              value={v.reminderMinutes[0] ?? ""}
              onChange={(e) => set("reminderMinutes", e.target.value === "" ? [] : [Number(e.target.value)])}
            >
              <option value="">Keine</option>
              {REMINDERS.map(([min, label]) => (
                <option key={min} value={min}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Beschreibung" htmlFor="ev-description">
            <Textarea id="ev-description" value={v.description} onChange={(e) => set("description", e.target.value)} rows={3} />
          </Field>
        </div>
      )}

      {result.conflicts && result.conflicts.length > 0 && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm" role="alert">
          <p className="flex items-center gap-2 font-medium text-warning">
            <AlertTriangle className="size-4" aria-hidden /> Terminkonflikt
          </p>
          <ul className="mt-1.5 grid gap-1 text-fg">
            {result.conflicts.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.memberIds.map(memberName).join(", ")}</span> hat bereits „{c.title}“ ·{" "}
                {dayLabel(c.startDate, { weekday: "short", day: "numeric", month: "short" })}, {c.startTime}–{c.endTime}
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" className="mt-3" loading={pending} onClick={() => submit(true)}>
            Trotzdem speichern
          </Button>
        </div>
      )}

      <Button type="submit" size="lg" loading={pending}>
        {v.id ? "Speichern" : "Termin erstellen"}
      </Button>
    </form>
  );
}
