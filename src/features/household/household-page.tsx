"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, CheckCheck, Download, Info, ListTodo, Plus, Recycle, Star } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import type { CalendarCategory } from "@/features/calendar/data";
import { IcalImport } from "@/features/calendar/ical-import";
import type { Occurrence } from "@/features/calendar/occurrences";
import { dayLabel } from "@/features/calendar/view-utils";
import { relativeDays, daysBetween, parsePlainDate } from "@/lib/dates";
import type { CompletionView, RoomView, TaskView } from "./data";
import { DUE_GROUP_LABELS, groupTasks } from "./grouping";
import { ROOM_ICON_MAP } from "./labels";
import { RoomForm } from "./room-form";
import { TaskForm, type TaskFormValues } from "./task-form";
import { TaskRow } from "./task-row";

type Tab = "aufgaben" | "raeume" | "muell" | "verlauf";

interface Props {
  tab: Tab;
  roomFilter: string | null;
  today: string;
  openTasks: TaskView[];
  doneTasks: TaskView[];
  rooms: RoomView[];
  history: CompletionView[];
  waste: Occurrence[];
  categories: CalendarCategory[];
  canImport: boolean;
}

type SheetState = { mode: "task"; values: TaskFormValues } | { mode: "room"; room?: RoomView } | { mode: "import" } | null;

export function HouseholdPage({ tab, roomFilter, today, openTasks, doneTasks, rooms, history, waste, categories, canImport }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { members, me, permissions, family } = useFamily();
  const canWrite = hasAccess(permissions.household, "write");
  const [person, setPerson] = useState<string | "all">("all");
  const [sheet, setSheet] = useState<SheetState>(null);

  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const go = (t: Tab, room?: string | null) => router.push(`${pathname}?tab=${t}${room ? `&raum=${room}` : ""}`, { scroll: false });
  const done = () => {
    setSheet(null);
    router.refresh();
  };

  const blank: TaskFormValues = {
    title: "",
    description: "",
    kind: "task",
    priority: "normal",
    roomId: roomFilter,
    dueDate: today,
    recurrenceRule: null,
    memberIds: [],
    points: 0,
  };
  const toForm = (t: TaskView): TaskFormValues => ({
    id: t.id,
    title: t.title,
    description: t.description ?? "",
    kind: t.kind,
    priority: t.priority,
    roomId: t.room_id,
    dueDate: t.due_date,
    recurrenceRule: t.recurrence_rule,
    memberIds: t.member_ids,
    points: t.points,
  });

  const filtered = openTasks.filter(
    (t) => (person === "all" || t.member_ids.includes(person)) && (!roomFilter || t.room_id === roomFilter),
  );
  const groups = groupTasks(filtered, today);
  const pointsByMember = new Map<string, number>();
  for (const h of history) if (h.memberId) pointsByMember.set(h.memberId, (pointsByMember.get(h.memberId) ?? 0) + h.points);

  const tabs: [Tab, string][] = [
    ["aufgaben", "Aufgaben"],
    ["raeume", "Räume"],
    ["muell", "Müll"],
    ["verlauf", "Verlauf"],
  ];

  return (
    <div>
      <PageHeader
        title="Haushalt"
        description={`${openTasks.length} offene Aufgaben`}
        actions={
          canWrite &&
          (tab === "raeume" ? (
            <Button onClick={() => setSheet({ mode: "room" })}>
              <Plus className="size-4" aria-hidden /> Raum
            </Button>
          ) : (
            <Button onClick={() => setSheet({ mode: "task", values: blank })}>
              <Plus className="size-4" aria-hidden /> Aufgabe
            </Button>
          ))
        }
      />

      <div className="mb-4 flex gap-1 rounded-lg bg-surface-2 p-1" role="tablist">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => go(key)}
            className={cn("h-9 flex-1 rounded-md text-sm font-medium text-fg-muted", tab === key && "bg-surface text-fg shadow-card")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "aufgaben" && (
        <>
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {[{ id: "all", label: "Alle" }, { id: me.id, label: "Meine" }].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPerson(p.id)}
                className={cn("h-8 shrink-0 rounded-full px-3.5 text-sm font-medium", person === p.id ? "bg-fg text-bg" : "bg-surface-2 text-fg-muted")}
              >
                {p.label}
              </button>
            ))}
            {members
              .filter((m) => m.id !== me.id)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPerson(m.id)}
                  className={cn("inline-flex h-8 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium", person === m.id ? "text-white" : "bg-surface-2 text-fg-muted")}
                  style={person === m.id ? { backgroundColor: m.color } : undefined}
                >
                  {person !== m.id && <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} />}
                  {m.displayName}
                </button>
              ))}
          </div>
          {roomFilter && (
            <div className="mb-3 flex items-center justify-between rounded-lg bg-accent-household/10 px-3 py-2 text-sm">
              <span>
                Raum: <strong>{roomName.get(roomFilter) ?? "Unbekannt"}</strong>
              </span>
              <button type="button" className="font-medium text-accent-household" onClick={() => go("aufgaben")}>
                Filter entfernen
              </button>
            </div>
          )}

          {groups.length === 0 ? (
            <Card>
              <EmptyState
                icon={CheckCheck}
                title="Alles erledigt"
                description="Keine offenen Aufgaben für diese Auswahl."
                action={
                  canWrite && (
                    <Button size="sm" variant="outline" onClick={() => setSheet({ mode: "task", values: blank })}>
                      Aufgabe anlegen
                    </Button>
                  )
                }
              />
            </Card>
          ) : (
            <div className="grid gap-4">
              {groups.map(({ group, tasks }) => (
                <section key={group}>
                  <h2 className={cn("mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-wide", group === "overdue" ? "text-danger" : "text-fg-subtle")}>
                    {DUE_GROUP_LABELS[group]} · {tasks.length}
                  </h2>
                  <Card className="p-1.5">
                    {tasks.map((t) => (
                      <TaskRow
                        key={`${t.id}-${t.due_date}`}
                        task={t}
                        today={today}
                        roomName={t.room_id ? roomName.get(t.room_id) : undefined}
                        showDate={group !== "today"}
                        onOpen={canWrite ? () => setSheet({ mode: "task", values: toForm(t) }) : undefined}
                      />
                    ))}
                  </Card>
                </section>
              ))}
            </div>
          )}

          {doneTasks.length > 0 && (
            <section className="mt-6">
              <h2 className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-wide text-fg-subtle">Zuletzt erledigt</h2>
              <Card className="p-1.5">
                {doneTasks.slice(0, 8).map((t) => (
                  <TaskRow key={t.id} task={t} today={today} roomName={t.room_id ? roomName.get(t.room_id) : undefined} />
                ))}
              </Card>
            </section>
          )}
        </>
      )}

      {tab === "raeume" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {rooms.map((r) => {
            const Icon = ROOM_ICON_MAP[r.icon] ?? ROOM_ICON_MAP.home;
            const count = openTasks.filter((t) => t.room_id === r.id).length;
            const overdue = openTasks.filter((t) => t.room_id === r.id && t.due_date && t.due_date < today).length;
            return (
              <Card key={r.id} className="flex flex-col p-4">
                <button type="button" className="flex flex-1 flex-col items-start text-left" onClick={() => go("aufgaben", r.id)}>
                  <span className="mb-3 inline-flex size-11 items-center justify-center rounded-lg bg-accent-household/12 text-accent-household">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-[15px] font-semibold">{r.name}</span>
                  <span className={cn("text-[13px]", overdue ? "text-danger" : "text-fg-muted")}>
                    {count === 0 ? "Keine offenen Aufgaben" : `${count} offen${overdue ? ` · ${overdue} überfällig` : ""}`}
                  </span>
                  {r.notes && <span className="mt-1 line-clamp-2 text-[12px] text-fg-subtle">{r.notes}</span>}
                </button>
                {canWrite && (
                  <button type="button" className="mt-3 self-start text-[13px] font-medium text-fg-muted hover:text-fg" onClick={() => setSheet({ mode: "room", room: r })}>
                    Bearbeiten
                  </button>
                )}
              </Card>
            );
          })}
          {rooms.length === 0 && (
            <Card className="col-span-full">
              <EmptyState icon={ListTodo} title="Noch keine Räume" />
            </Card>
          )}
        </div>
      )}

      {tab === "muell" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <Card className="p-2">
            {waste.length === 0 ? (
              <EmptyState
                icon={Recycle}
                title="Keine Abfuhrtermine"
                description="Importiere den Abfuhrkalender eures Landkreises – die Termine erscheinen dann hier und im Kalender."
                action={
                  canImport && (
                    <Button size="sm" variant="outline" onClick={() => setSheet({ mode: "import" })}>
                      <Download className="size-4" aria-hidden /> Abfuhrkalender importieren
                    </Button>
                  )
                }
              />
            ) : (
              <ul>
                {waste.map((o) => {
                  const days = daysBetween(parsePlainDate(today), parsePlainDate(o.startDate));
                  return (
                    <li key={o.key} className={cn("flex items-center gap-3 rounded-lg px-3 py-3", days <= 1 && "bg-accent-household/10")}>
                      <Recycle className="size-5 shrink-0 text-accent-household" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{o.title}</p>
                        <p className="text-[13px] text-fg-muted">{dayLabel(o.startDate, { weekday: "long", day: "numeric", month: "long" })}</p>
                      </div>
                      <span className={cn("text-[13px] font-medium", days <= 1 ? "text-accent-household" : "text-fg-subtle")}>{relativeDays(days)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
              <Info className="size-4 text-fg-muted" aria-hidden /> So kommt der Abfuhrkalender in die App
            </h2>
            <ol className="ml-4 list-decimal space-y-1.5 text-sm text-fg-muted">
              <li>Auf der Website der Abfallwirtschaft eures Landkreises (z. B. Landkreis Unterallgäu) den Abfuhrkalender für eure Straße öffnen.</li>
              <li>Den Export als iCal/ICS herunterladen oder die Abo-Adresse (webcal://…) kopieren.</li>
              <li>Hier importieren. Ein erneuter Import (z. B. fürs neue Jahr) aktualisiert die Termine, ohne Duplikate.</li>
            </ol>
            {canImport && (
              <Button className="mt-4 w-full" variant="outline" onClick={() => setSheet({ mode: "import" })}>
                <Download className="size-4" aria-hidden /> Importieren
              </Button>
            )}
            <Button className="mt-2 w-full" variant="ghost" onClick={() => router.push("/kalender")}>
              <CalendarDays className="size-4" aria-hidden /> Im Kalender ansehen
            </Button>
          </Card>
        </div>
      )}

      {tab === "verlauf" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card className="p-2">
            {history.length === 0 ? (
              <EmptyState icon={CheckCheck} title="Noch nichts erledigt" description="Erledigte Aufgaben erscheinen hier." />
            ) : (
              <ul>
                {history.map((h) => {
                  const m = members.find((x) => x.id === h.memberId);
                  return (
                    <li key={h.id} className="flex items-center gap-3 px-3 py-2.5">
                      {m ? <Avatar name={m.displayName} color={m.color} size="sm" /> : <span className="size-8 rounded-full bg-surface-3" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px]">{h.title}</p>
                        <p className="text-[13px] text-fg-muted">
                          {m?.displayName ?? "Unbekannt"} ·{" "}
                          {new Date(h.completedAt).toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: family.timezone })}
                        </p>
                      </div>
                      {h.points > 0 && (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-meals">
                          <Star className="size-3.5" aria-hidden /> {h.points}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 text-[15px] font-semibold">Punkte (letzte Erledigungen)</h2>
            <ul className="grid gap-2">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar name={m.displayName} color={m.color} size="sm" />
                  <span className="flex-1 text-[15px]">{m.displayName}</span>
                  <span className="text-[15px] font-semibold tabular-nums">{pointsByMember.get(m.id) ?? 0}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-fg-subtle">Belohnungen und Familien-Challenges folgen in Phase 6.</p>
          </Card>
        </div>
      )}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "task" && (
          <SheetContent title={sheet.values.id ? "Aufgabe bearbeiten" : "Neue Aufgabe"}>
            <TaskForm initial={sheet.values} rooms={rooms} today={today} onDone={done} />
          </SheetContent>
        )}
        {sheet?.mode === "room" && (
          <SheetContent title={sheet.room ? "Raum bearbeiten" : "Neuer Raum"}>
            <RoomForm initial={sheet.room} onDone={done} />
          </SheetContent>
        )}
        {sheet?.mode === "import" && (
          <SheetContent title="Abfuhrkalender importieren">
            <IcalImport categories={categories} defaultCategoryKey="waste" onDone={done} />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
