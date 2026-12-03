"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { deleteRoom, saveRoom } from "./actions";
import { ROOM_ICON_MAP } from "./labels";
import { ROOM_ICONS } from "./schemas";

export function RoomForm({
  initial,
  onDone,
}: {
  initial?: { id: string; name: string; icon: string; notes: string | null };
  onDone: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "home");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveRoom({ id: initial?.id, name, icon: icon as (typeof ROOM_ICONS)[number], notes });
          if (res.ok) {
            toast(res.message ?? "Gespeichert");
            onDone();
          } else setError(res.fieldErrors?.name ?? res.error);
        });
      }}
    >
      <Field label="Name" htmlFor="room-name" error={error}>
        <Input id="room-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Hauswirtschaftsraum" autoFocus={!initial} />
      </Field>
      <Field label="Symbol" htmlFor="room-icon">
        <div className="flex flex-wrap gap-2" role="radiogroup" id="room-icon">
          {ROOM_ICONS.map((key) => {
            const Icon = ROOM_ICON_MAP[key];
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={icon === key}
                aria-label={key}
                onClick={() => setIcon(key)}
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-lg",
                  icon === key ? "bg-accent-household text-white" : "bg-surface-2 text-fg-muted",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Notizen" htmlFor="room-notes" hint="z. B. Maße, Farbcodes, Filtertypen">
        <Textarea id="room-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {initial ? (
          confirm ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteRoom(initial.id);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    onDone();
                  }
                })
              }
            >
              Wirklich löschen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {initial ? "Speichern" : "Raum anlegen"}
        </Button>
      </div>
    </form>
  );
}
