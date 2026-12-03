"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { getSiteUrl } from "@/lib/site-url";

const email = z.string().trim().toLowerCase().pipe(z.email("Bitte eine gültige E-Mail-Adresse eingeben."));
const password = z.string().min(8, "Mindestens 8 Zeichen.").max(72, "Höchstens 72 Zeichen.");

function safeNext(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  // Nur interne Pfade erlauben (Schutz vor Open Redirects)
  return v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Bitte Passwort eingeben.") })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: friendlyError(error.message) };

  redirect(safeNext(formData.get("next")));
}

export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      displayName: z.string().trim().min(1, "Bitte gib deinen Namen ein.").max(60),
      email,
      password,
    })
    .safeParse({
      displayName: formData.get("displayName"),
      email: formData.get("email"),
      password: formData.get("password"),
    });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next === "/" ? "/onboarding" : next)}`,
    },
  });
  if (error) return { error: friendlyError(error.message) };

  // Ohne Session ist eine E-Mail-Bestätigung erforderlich
  if (!data.session) {
    return {
      ok: true,
      message: "Fast geschafft! Wir haben dir eine E-Mail geschickt. Bitte bestätige deine Adresse.",
    };
  }
  redirect(next === "/" ? "/onboarding" : next);
}

export async function requestPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email }).safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/auth/neues-passwort`,
  });
  if (error) return { error: friendlyError(error.message) };
  return {
    ok: true,
    message: "Falls ein Konto existiert, erhältst du in Kürze eine E-Mail mit einem Link.",
  };
}

export async function updatePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ password }).safeParse({ password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: friendlyError(error.message) };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
