"use client";

import { useEffect, useState, useTransition } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Bell, CheckCircle2, Circle, Copy, MapPin, Pencil, Repeat, Send, Sparkles, Trash2, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { addDays, describeRule, parseRule } from "@/lib/recurrence";
import { formatPlainDate, parsePlainDate, todayIn } from "@/lib/dates";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { addComment, createFollowUpTasks, deleteComment, deleteEvent, loadComments, loadLinkedTasks } from "./actions";
import { suggestFollowUps } from "./followups";
import type { EventRecord, Occurrence } from "./occurrences";
import { dayLabel } from "./view-utils";

type Comment = Awaited<ReturnType<typeof loadComments>>[number];
type LinkedTask = Awaited<ReturnType<typeof loadLinkedTasks>>[number];

export function formatWhen(o: Occurrence) {
  const startLabel = dayLabel(o.startDate, { weekday: "long", day: "numeric", month: "long" });
  if (o.allDay) {
    return o.endDate === o.startDate ? `${startLabel} · ganztägig` : `${startLabel} – ${dayLabel(o.endDate, { day: "numeric", month: "long" })}`;
  }
  return o.endDate === o.startDate
    ? `${startLabel} · ${o.startTime}–${o.endTime}`
    : `${startLabel}, ${o.startTime} – ${dayLabel(o.endDate, { day: "numeric", month: "short" })}, ${o.endTime}`;
}

export function EventDetail({
  occurrence: o,
  record,
  categoryName,
  color,
  onEdit,
  onDuplicate,
  onDeleted,
}: {
  occurrence: Occurrence;
  record: EventRecord | undefined;
  categoryName: string | null;
  color: string;
  onEdit: () => void;
  onDuplicate: () => void;
  onDeleted: () => void;
}) {
  const { members, me, permissions, family } = useFamily();
  const toast = useToast();
  const canWrite = hasAccess(permissions.calendar, "write");
  const canTasks = hasAccess(permissions.household, "write");
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [linked, setLinked] = useState<LinkedTask[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Kommentare beziehen sich auf den konkreten Datensatz (Serie bzw. Einzeltermin)
  const eventId = o.eventId;
  useEffect(() => {
    let active = true;
    Promise.all([loadComments(eventId), loadLinkedTasks(eventId)]).then(([c, t]) => {
      if (!active) return;
      setComments(c);
      setLinked(t);
    });
    return () => {
      active = false;
    };
  }, [eventId]);

  const people = members.filter((m) => o.memberIds.includes(m.id));
  const name = (id: string | null | undefined) => members.find((m) => m.id === id)?.displayName;
  const rule = record?.recurrence_rule ? describeRule(parseRule(record.recurrence_rule)) : o.isRecurring ? "Teil einer Serie (geändert)" : null;

  // Folgeaufgaben-Vorschläge, die noch nicht angelegt wurden
  const today = formatPlainDate(todayIn(family.timezone));
  const suggestions = suggestFollowUps(o.title, record?.description ?? "").filter((s) => !linked.some((t) => t.title === s.title));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(suggestions.map((s) => s.title)));

  const createTasks = () =>
    start(async () => {
      const tasks = suggestions
        .filter((s) => selected.has(s.title))
        .map((s) => {
          const due = formatPlainDate(addDays(parsePlainDate(o.startDate), s.offsetDays));
          return { title: s.title, dueDate: due < today ? today : due, memberIds: [] as string[] };
        });
      const res = await createFollowUpTasks({ eventId, tasks });
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Erstellt");
        setLinked(await loadLinkedTasks(eventId));
      }
    });

  const remove = (scope: "single" | "all") =>
    start(async () => {
      const res = await deleteEvent({ id: o.eventId, scope, occurrenceDate: o.occurrenceDate });
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Gelöscht");
        onDeleted();
      }
    });

  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3">
        <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        <div className="min-w-0">
          <p className="text-[15px] text-fg">{formatWhen(o)}</p>
          {categoryName && <p className="text-sm text-fg-muted">{categoryName}</p>}
        </div>
      </div>

      <ul className="grid gap-2.5 text-[15px]">
        {rule && (
          <li className="flex items-center gap-3 text-fg-muted">
            <Repeat className="size-4 shrink-0" aria-hidden /> {rule}
          </li>
        )}
        {o.location && (
          <li className="flex items-center gap-3">
            <MapPin className="size-4 shrink-0 text-fg-muted" aria-hidden />
            <a className="underline-offset-2 hover:underline" href={`https://maps.apple.com/?q=${encodeURIComponent(o.location)}`} target="_blank" rel="noreferrer">
              {o.location}
            </a>
          </li>
        )}
        {people.length > 0 && (
          <li className="flex items-center gap-3">
            <Users className="size-4 shrink-0 text-fg-muted" aria-hidden />
            <span className="flex flex-wrap gap-1.5">
              {people.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2.5 text-sm">
                  <Avatar name={p.displayName} color={p.color} size="xs" /> {p.displayName}
                </span>
              ))}
            </span>
          </li>
        )}
        {record?.dropoff_member_id && (
          <li className="flex items-center gap-3">
            <ArrowDownToLine className="size-4 shrink-0 text-fg-muted" aria-hidden /> Bringt: {name(record.dropoff_member_id)}
          </li>
        )}
        {record?.pickup_member_id && (
          <li className="flex items-center gap-3">
            <ArrowUpFromLine className="size-4 shrink-0 text-fg-muted" aria-hidden /> Holt ab: {name(record.pickup_member_id)}
          </li>
        )}
        {record && record.reminder_minutes.length > 0 && (
          <li className="flex items-center gap-3 text-fg-muted">
            <Bell className="size-4 shrink-0" aria-hidden /> Erinnerung gespeichert (Push folgt in Phase 8)
          </li>
        )}
      </ul>

      {record?.description && <p className="whitespace-pre-line rounded-lg bg-surface-2/60 p-3 text-[15px]">{record.description}</p>}

      {canWrite && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onEdit}>
            <Pencil className="size-4" aria-hidden /> Bearbeiten
          </Button>
          <Button variant="secondary" size="sm" onClick={onDuplicate}>
            <Copy className="size-4" aria-hidden /> Duplizieren
          </Button>
          {!confirmDelete ? (
            <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          ) : o.isRecurring ? (
            <>
              <Button variant="danger" size="sm" loading={pending} onClick={() => remove("single")}>
                Nur diesen
              </Button>
              <Button variant="danger" size="sm" loading={pending} onClick={() => remove("all")}>
                Ganze Serie
              </Button>
            </>
          ) : (
            <Button variant="danger" size="sm" loading={pending} onClick={() => remove("all")}>
              Wirklich löschen?
            </Button>
          )}
        </div>
      )}

      {/* Folgeaufgaben */}
      {(linked.length > 0 || (canTasks && suggestions.length > 0)) && (
        <section className="rounded-lg border border-border p-3">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="size-4 text-accent-household" aria-hidden /> Folgeaufgaben
          </h3>
          {linked.length > 0 && (
            <ul className="mb-2 grid gap-1">
              {linked.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-[15px]">
                  {t.status === "done" ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-fg-subtle" aria-hidden />}
                  <span className={cn(t.status === "done" && "text-fg-subtle line-through")}>{t.title}</span>
                  {t.due_date && <span className="ml-auto text-[13px] text-fg-subtle">{dayLabel(t.due_date, { day: "numeric", month: "short" })}</span>}
                </li>
              ))}
            </ul>
          )}
          {canTasks && suggestions.length > 0 && (
            <>
              <p className="mb-1.5 text-[13px] text-fg-muted">Vorschläge – wähle aus, was angelegt werden soll:</p>
              <ul className="grid gap-1">
                {suggestions.map((s) => {
                  const due = addDays(parsePlainDate(o.startDate), s.offsetDays);
                  return (
                    <li key={s.title}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-md px-1 py-1.5 text-[15px] hover:bg-surface-2">
                        <input
                          type="checkbox"
                          className="size-5 accent-[var(--accent-household)]"
                          checked={selected.has(s.title)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(s.title);
                            else next.delete(s.title);
                            setSelected(next);
                          }}
                        />
                        <span className="flex-1">{s.title}</span>
                        <span className="text-[13px] text-fg-subtle">{dayLabel(formatPlainDate(due), { day: "numeric", month: "short" })}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <Button size="sm" variant="outline" className="mt-2" disabled={selected.size === 0} loading={pending} onClick={createTasks}>
                Ausgewählte Aufgaben anlegen
              </Button>
            </>
          )}
        </section>
      )}

      {/* Kommentare */}
      <section>
        <h3 className="mb-2 text-sm font-semibold">Kommentare</h3>
        {comments === null ? (
          <p className="text-sm text-fg-subtle">Wird geladen …</p>
        ) : (
          <ul className="mb-3 grid gap-2">
            {comments.length === 0 && <li className="text-sm text-fg-subtle">Noch keine Kommentare.</li>}
            {comments.map((c) => {
              const author = members.find((m) => m.id === c.authorId);
              return (
                <li key={c.id} className="flex gap-2.5">
                  <Avatar name={author?.displayName ?? "?"} color={author?.color ?? "#64748b"} size="xs" className="mt-0.5" />
                  <div className="min-w-0 flex-1 rounded-lg bg-surface-2/60 px-3 py-2">
                    <p className="text-[12px] text-fg-muted">
                      {author?.displayName ?? "Ehemaliges Mitglied"} ·{" "}
                      {new Date(c.createdAt).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: family.timezone })}
                    </p>
                    <p className="whitespace-pre-line text-[15px]">{c.body}</p>
                  </div>
                  {(c.authorId === me.id || canWrite) && (
                    <button
                      type="button"
                      className="self-start p-1 text-fg-subtle hover:text-danger"
                      aria-label="Kommentar löschen"
                      onClick={() =>
                        start(async () => {
                          const res = await deleteComment(c.id);
                          if (res.error) toast(res.error, "error");
                          else setComments(await loadComments(eventId));
                        })
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            start(async () => {
              const res = await addComment({ eventId, body: draft });
              if (res.error) toast(res.error, "error");
              else {
                setDraft("");
                setComments(await loadComments(eventId));
              }
            });
          }}
        >
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Kommentar schreiben …" aria-label="Kommentar" />
          <Button type="submit" size="icon" variant="secondary" aria-label="Senden" disabled={!draft.trim()} loading={pending}>
            {!pending && <Send className="size-4" aria-hidden />}
          </Button>
        </form>
      </section>
    </div>
  );
}
