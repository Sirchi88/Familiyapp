"use client";

import { useActionState, useState } from "react";
import { Home, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/actions/types";
import { cn } from "@/lib/utils";
import { createFamily, joinFamily } from "./actions";
import { ColorPicker } from "./color-picker";
import { MEMBER_COLORS } from "./constants";

type Mode = "create" | "join";

export function Onboarding({ defaultName, initialCode }: { defaultName: string; initialCode?: string }) {
  const [mode, setMode] = useState<Mode>(initialCode ? "join" : "create");
  const [color, setColor] = useState<string>(MEMBER_COLORS[0]);
  const [createState, createAction, creating] = useActionState(createFamily, initialActionState);
  const [joinState, joinAction, joining] = useActionState(joinFamily, initialActionState);

  return (
    <div className="grid gap-5">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Willkommen, {defaultName || "schön, dass du da bist"}!</h1>
        <p className="mt-1.5 text-[15px] text-fg-muted">Lege deine Familie an oder tritt einer bestehenden Familie bei.</p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="tablist">
        {(
          [
            ["create", "Familie anlegen", Home],
            ["join", "Beitreten", KeyRound],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-md text-sm font-medium text-fg-muted transition-colors",
              mode === key && "bg-surface text-fg shadow-card",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {mode === "create" ? (
        <Card className="p-6">
          <form action={createAction} className="grid gap-4" noValidate>
            <Field label="Name der Familie" htmlFor="familyName" error={createState.fieldErrors?.familyName}>
              <Input id="familyName" name="familyName" placeholder="z. B. Familie Müller" required />
            </Field>
            <Field label="Dein Name in der Familie" htmlFor="displayName" error={createState.fieldErrors?.displayName}>
              <Input id="displayName" name="displayName" defaultValue={defaultName} placeholder="z. B. Papa oder Daniel" required />
            </Field>
            <Field label="Deine Farbe" htmlFor="color" hint="Wird z. B. im Kalender für deine Termine verwendet.">
              <ColorPicker name="color" value={color} onChange={setColor} />
            </Field>
            {createState.error && (
              <p className="rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
                {createState.error}
              </p>
            )}
            <Button type="submit" size="lg" loading={creating}>
              Familie anlegen
            </Button>
          </form>
        </Card>
      ) : (
        <Card className="p-6">
          <form action={joinAction} className="grid gap-4" noValidate>
            <Field label="Einladungscode" htmlFor="code" error={joinState.fieldErrors?.code} hint="Du erhältst den Code von einem Familienmitglied.">
              <Input
                id="code"
                name="code"
                defaultValue={initialCode}
                autoCapitalize="characters"
                autoComplete="off"
                className="font-mono tracking-[0.2em] uppercase"
                maxLength={10}
                required
              />
            </Field>
            <Field label="Dein Name in der Familie" htmlFor="joinName" error={joinState.fieldErrors?.displayName}>
              <Input id="joinName" name="displayName" defaultValue={defaultName} />
            </Field>
            {joinState.error && (
              <p className="rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
                {joinState.error}
              </p>
            )}
            <Button type="submit" size="lg" loading={joining}>
              Familie beitreten
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
