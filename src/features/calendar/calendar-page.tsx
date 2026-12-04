"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useFamily } from "@/components/layout/family-provider";
import { formatPlainDate, parsePlainDate } from "@/lib/dates";
import type { Holiday } from "@/lib/holidays";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import type { CalendarCategory } from "./data";
import { EventDetail } from "./event-detail";
import { EventRow, occurrenceColor } from "./event-chip";
import { EventForm, type EventFormValues } from "./event-form";
import { IcalImport } from "./ical-import";
import { syncDueSubscriptions } from "@/features/connections/actions";

// Verbundene Kalender (Google & Co.) höchstens einmal pro Seitenaufruf prüfen
let subscriptionCheckDone = false;
import { MonthView } from "./month-view";
import { occurrencesOnDay, type EventRecord, type Occurrence } from "./occurrences";
import { TimeGrid } from "./time-grid";
import { dayLabel, eachDay, shiftDate, viewRange, viewTitle, type CalendarView } from "./view-utils";

export interface SchoolHolidayView {
  startDate: string;
  endDate: string;
  name: string;
}

type SheetState =
  | { mode: "detail"; occurrence: Occurrence }
  | { mode: "form"; values: EventFormValues; seriesOccurrence: boolean }
  | { mode: "import" }
  | null;

export function CalendarPage({
  view,
  date,
  today,
  nowMinutes,
  occurrences,
  records,
  categories,
  holidays,
  schoolHolidays,
  stateName,
}: {
  view: CalendarView;
  date: string;
  today: string;
  nowMinutes: number;
  occurrences: Occurrence[];
  records: EventRecord[];
  categories: CalendarCategory[];
  holidays: Holiday[];
  schoolHolidays: SchoolHolidayView[] | null;
  stateName: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { members, permissions } = useFamily();
  const canWrite = hasAccess(permissions.calendar, "write");
  useEffect(() => {
    if (!canWrite || subscriptionCheckDone) return;
    subscriptionCheckDone = true;
    syncDueSubscriptions()
      .then((r) => r.synced > 0 && router.refresh())
      .catch(() => {});
  }, [canWrite, router]);
  const [filter, setFilter] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const current = parsePlainDate(date);
  const { from, to } = viewRange(view, current);

  const go = (nextView: CalendarView, nextDate: string) => router.push(`${pathname}?ansicht=${nextView}&datum=${nextDate}`, { scroll: false });

  const categoryColors = useMemo(() => new Map(categories.map((c) => [c.id, c.color])), [categories]);
  const memberColors = useMemo(() => new Map(members.map((m) => [m.id, m.color])), [members]);
  const colorOf = (o: Occurrence) => occurrenceColor(o, categoryColors, memberColors);
  const recordsById = useMemo(() => new Map(records.map((r) => [r.id, r])), [records]);

  const visible = filter.length ? occurrences.filter((o) => o.memberIds.some((m) => filter.includes(m))) : occurrences;
  const holidayMap = useMemo(() => new Map(holidays.map((h) => [h.date, h])), [holidays]);
  const schoolDays = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of schoolHolidays ?? []) {
      for (const d of eachDay(parsePlainDate(h.startDate), parsePlainDate(h.endDate))) map.set(d, h.name);
    }
    return map;
  }, [schoolHolidays]);

  const newEvent = (day: string, time?: string): EventFormValues => {
    const startTime = time ?? "09:00";
    const [h, m] = startTime.split(":").map(Number);
    const endH = Math.min(h + 1, 23);
    return {
      scope: "all",
      title: "",
      description: "",
      location: "",
      allDay: false,
      startDate: day,
      startTime,
      endDate: day,
      endTime: `${String(endH).padStart(2, "0")}:${String(endH === 23 && h === 23 ? 59 : m).padStart(2, "0")}`,
      categoryId: null,
      memberIds: [],
      recurrenceRule: null,
      reminderMinutes: [],
      dropoffMemberId: null,
      pickupMemberId: null,
    };
  };

  const formFrom = (o: Occurrence, duplicate = false): EventFormValues => {
    const record = recordsById.get(o.eventId);
    return {
      id: duplicate ? undefined : o.eventId,
      scope: o.isRecurring && !duplicate ? "single" : "all",
      occurrenceDate: o.occurrenceDate ?? undefined,
      title: o.title,
      description: record?.description ?? "",
      location: o.location ?? "",
      allDay: o.allDay,
      startDate: o.startDate,
      startTime: o.startTime,
      endDate: o.endDate,
      endTime: o.endTime,
      categoryId: o.categoryId,
      memberIds: o.memberIds,
      recurrenceRule: duplicate ? null : (record?.recurrence_rule ?? null),
      reminderMinutes: record?.reminder_minutes ?? [],
      dropoffMemberId: record?.dropoff_member_id ?? null,
      pickupMemberId: record?.pickup_member_id ?? null,
    };
  };

  const closeAndRefresh = () => {
    setSheet(null);
    router.refresh();
  };

  const selectedDayList = occurrencesOnDay(visible, date);
  const weekDays = eachDay(from, to);

  return (
    <div>
      {/* Kopf */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => go(view, formatPlainDate(shiftDate(view, current, -1)))} aria-label="Zurück">
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <h1 className="min-w-0 text-xl font-semibold capitalize tracking-tight sm:text-2xl">{viewTitle(view, current)}</h1>
          <Button variant="ghost" size="icon" onClick={() => go(view, formatPlainDate(shiftDate(view, current, 1)))} aria-label="Weiter">
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => go(view, today)} disabled={date === today}>
            Heute
          </Button>
          <div className="flex rounded-md bg-surface-2 p-0.5" role="tablist" aria-label="Ansicht">
            {(
              [
                ["tag", "Tag"],
                ["woche", "Woche"],
                ["monat", "Monat"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={view === key}
                onClick={() => go(key, date)}
                className={cn("h-8 rounded-[6px] px-3 text-sm font-medium text-fg-muted", view === key && "bg-surface text-fg shadow-card")}
              >
                {label}
              </button>
            ))}
          </div>
          {canWrite && (
            <>
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => setSheet({ mode: "import" })}>
                <Download className="size-4" aria-hidden /> Import
              </Button>
              <Button size="sm" onClick={() => setSheet({ mode: "form", values: newEvent(date), seriesOccurrence: false })}>
                <CalendarPlus className="size-4" aria-hidden /> <span className="hidden sm:inline">Termin</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Personenfilter */}
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Nach Personen filtern">
        <button
          type="button"
          onClick={() => setFilter([])}
          className={cn("h-8 shrink-0 rounded-full px-3.5 text-sm font-medium", filter.length === 0 ? "bg-fg text-bg" : "bg-surface-2 text-fg-muted")}
        >
          Alle
        </button>
        {members.map((m) => {
          const active = filter.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? filter.filter((f) => f !== m.id) : [...filter, m.id])}
              className={cn("inline-flex h-8 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium", active ? "text-white" : "bg-surface-2 text-fg-muted")}
              style={active ? { backgroundColor: m.color } : undefined}
            >
              {!active && <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} />}
              {m.displayName}
            </button>
          );
        })}
      </div>

      {view === "monat" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <MonthView
            from={from}
            to={to}
            month={current.month}
            selected={date}
            today={today}
            occurrences={visible}
            holidays={holidayMap}
            schoolHolidayDays={schoolDays}
            colorOf={colorOf}
            onSelectDay={(d) => go("monat", d)}
            onOpen={(o) => setSheet({ mode: "detail", occurrence: o })}
          />
          <DayAgenda
            day={date}
            list={selectedDayList}
            holiday={holidayMap.get(date)}
            school={schoolDays.get(date)}
            colorOf={colorOf}
            onOpen={(o) => setSheet({ mode: "detail", occurrence: o })}
            onCreate={canWrite ? () => setSheet({ mode: "form", values: newEvent(date), seriesOccurrence: false }) : undefined}
          />
        </div>
      )}

      {view !== "monat" && (
        <>
          {/* Tablet/Desktop: Zeitraster */}
          <div className={cn(view === "woche" ? "hidden md:block" : "block")}>
            <TimeGrid
              days={view === "woche" ? weekDays : [date]}
              today={today}
              nowMinutes={nowMinutes}
              occurrences={visible}
              holidays={holidayMap}
              colorOf={colorOf}
              onOpen={(o) => setSheet({ mode: "detail", occurrence: o })}
              onCreateAt={(d, t) => canWrite && setSheet({ mode: "form", values: newEvent(d, t), seriesOccurrence: false })}
            />
          </div>
          {/* iPhone-Woche: Agenda je Tag */}
          {view === "woche" && (
            <div className="grid gap-3 md:hidden">
              {weekDays.map((d) => (
                <DayAgenda
                  key={d}
                  day={d}
                  compact
                  list={occurrencesOnDay(visible, d)}
                  holiday={holidayMap.get(d)}
                  school={schoolDays.get(d)}
                  colorOf={colorOf}
                  isToday={d === today}
                  onOpen={(o) => setSheet({ mode: "detail", occurrence: o })}
                />
              ))}
            </div>
          )}
        </>
      )}

      <p className="mt-4 text-[12px] text-fg-subtle">
        Feiertage: {stateName} (regional geltende Feiertage grau).{" "}
        {schoolHolidays === null ? "Schulferien konnten gerade nicht geladen werden." : "Schulferien: OpenHolidays API."}
      </p>

      <Sheet open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)}>
        {sheet?.mode === "detail" && (
          <SheetContent title={sheet.occurrence.title}>
            <EventDetail
              key={sheet.occurrence.key}
              occurrence={sheet.occurrence}
              record={recordsById.get(sheet.occurrence.eventId)}
              categoryName={categories.find((c) => c.id === sheet.occurrence.categoryId)?.name ?? null}
              color={colorOf(sheet.occurrence)}
              onEdit={() => setSheet({ mode: "form", values: formFrom(sheet.occurrence), seriesOccurrence: sheet.occurrence.isRecurring && !recordsById.get(sheet.occurrence.eventId)?.recurrence_parent_id })}
              onDuplicate={() => setSheet({ mode: "form", values: { ...formFrom(sheet.occurrence, true), title: sheet.occurrence.title }, seriesOccurrence: false })}
              onDeleted={closeAndRefresh}
            />
          </SheetContent>
        )}
        {sheet?.mode === "form" && (
          <SheetContent title={sheet.values.id ? "Termin bearbeiten" : "Neuer Termin"}>
            <EventForm
              initial={sheet.values}
              categories={categories}
              isSeriesOccurrence={sheet.seriesOccurrence}
              onSaved={() => closeAndRefresh()}
            />
          </SheetContent>
        )}
        {sheet?.mode === "import" && (
          <SheetContent title="Kalender importieren" description="Termine aus einer iCal-Datei oder einem Kalender-Abo übernehmen.">
            <IcalImport categories={categories} onDone={closeAndRefresh} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function DayAgenda({
  day,
  list,
  holiday,
  school,
  colorOf,
  onOpen,
  onCreate,
  compact,
  isToday,
}: {
  day: string;
  list: Occurrence[];
  holiday?: Holiday;
  school?: string;
  colorOf: (o: Occurrence) => string;
  onOpen: (o: Occurrence) => void;
  onCreate?: () => void;
  compact?: boolean;
  isToday?: boolean;
}) {
  const { members } = useFamily();
  return (
    <section className="rounded-xl border border-border bg-surface p-3 shadow-card">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-2">
        <h2 className={cn("text-[15px] font-semibold", isToday && "text-accent-calendar")}>{dayLabel(day)}</h2>
        {(holiday || school) && <span className={cn("truncate text-[12px]", holiday ? (holiday.partial ? "text-fg-subtle" : "text-accent-family") : "text-accent-trips")}>{holiday?.name ?? school}</span>}
      </div>
      {list.length === 0 ? (
        compact ? (
          <p className="px-2 py-1 text-sm text-fg-subtle">Keine Termine</p>
        ) : (
          <EmptyState
            icon={CalendarPlus}
            title="Keine Termine"
            action={
              onCreate && (
                <Button size="sm" variant="outline" onClick={onCreate}>
                  Termin hinzufügen
                </Button>
              )
            }
          />
        )
      ) : (
        <ul className="grid">
          {list.map((o) => (
            <li key={o.key}>
              <EventRow occurrence={o} color={colorOf(o)} members={members} onClick={() => onOpen(o)} compact={compact} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
