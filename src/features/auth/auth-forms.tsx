"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { initialActionState, type ActionState } from "@/lib/actions/types";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

function FormError({ state }: { state: ActionState }) {
  if (!state.error) return null;
  return (
    <p className="rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
      {state.error}
    </p>
  );
}

function SuccessNotice({ message }: { message: string }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <CheckCircle2 className="size-10 text-success" aria-hidden />
      <p className="text-[15px]">{message}</p>
      <Link href="/login" className="text-sm font-medium text-accent-calendar">
        Zur Anmeldung
      </Link>
    </Card>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initialActionState);
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold tracking-tight">Willkommen zurück</h1>
      <p className="mt-1 text-sm text-fg-muted">Melde dich bei deiner Familienzentrale an.</p>
      <form action={action} className="mt-6 grid gap-4" noValidate>
        <input type="hidden" name="next" value={next ?? "/"} />
        <Field label="E-Mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!state.fieldErrors?.email} />
        </Field>
        <Field label="Passwort" htmlFor="password" error={state.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!state.fieldErrors?.password} />
        </Field>
        <FormError state={state} />
        <Button type="submit" size="lg" loading={pending}>
          Anmelden
        </Button>
      </form>
      <div className="mt-5 flex items-center justify-between text-sm">
        <Link href="/passwort-vergessen" className="text-fg-muted hover:text-fg">
          Passwort vergessen?
        </Link>
        <Link href={next ? `/registrieren?next=${encodeURIComponent(next)}` : "/registrieren"} className="font-medium text-accent-calendar">
          Konto erstellen
        </Link>
      </div>
    </Card>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signUp, initialActionState);
  if (state.ok && state.message) return <SuccessNotice message={state.message} />;
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold tracking-tight">Konto erstellen</h1>
      <p className="mt-1 text-sm text-fg-muted">Danach legst du deine Familie an oder trittst einer bei.</p>
      <form action={action} className="mt-6 grid gap-4" noValidate>
        <input type="hidden" name="next" value={next ?? "/"} />
        <Field label="Dein Name" htmlFor="displayName" error={state.fieldErrors?.displayName}>
          <Input id="displayName" name="displayName" autoComplete="given-name" required aria-invalid={!!state.fieldErrors?.displayName} />
        </Field>
        <Field label="E-Mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!state.fieldErrors?.email} />
        </Field>
        <Field label="Passwort" htmlFor="password" error={state.fieldErrors?.password} hint="Mindestens 8 Zeichen.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required aria-invalid={!!state.fieldErrors?.password} />
        </Field>
        <FormError state={state} />
        <Button type="submit" size="lg" loading={pending}>
          Registrieren
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-fg-muted">
        Bereits registriert?{" "}
        <Link href="/login" className="font-medium text-accent-calendar">
          Anmelden
        </Link>
      </p>
    </Card>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialActionState);
  if (state.ok && state.message) return <SuccessNotice message={state.message} />;
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold tracking-tight">Passwort zurücksetzen</h1>
      <p className="mt-1 text-sm text-fg-muted">Wir senden dir einen Link zum Festlegen eines neuen Passworts.</p>
      <form action={action} className="mt-6 grid gap-4" noValidate>
        <Field label="E-Mail" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
        </Field>
        <FormError state={state} />
        <Button type="submit" size="lg" loading={pending}>
          Link senden
        </Button>
      </form>
      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="text-fg-muted hover:text-fg">
          Zurück zur Anmeldung
        </Link>
      </p>
    </Card>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialActionState);
  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold tracking-tight">Neues Passwort</h1>
      <form action={action} className="mt-6 grid gap-4" noValidate>
        <Field label="Neues Passwort" htmlFor="password" error={state.fieldErrors?.password} hint="Mindestens 8 Zeichen.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </Field>
        <FormError state={state} />
        <Button type="submit" size="lg" loading={pending}>
          Passwort speichern
        </Button>
      </form>
    </Card>
  );
}
