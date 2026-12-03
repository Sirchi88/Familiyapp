export interface ActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
}

export const initialActionState: ActionState = {};

/** Wandelt zod-Fehler in ein Feld → Meldung-Objekt um. */
export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Übersetzt technische Datenbank-/Auth-Fehler in verständliche Meldungen. */
export function friendlyError(message: string | undefined): string {
  if (!message) return "Unbekannter Fehler. Bitte versuche es erneut.";
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-Mail oder Passwort ist falsch.";
  if (m.includes("user already registered")) return "Für diese E-Mail-Adresse existiert bereits ein Konto.";
  if (m.includes("email not confirmed")) return "Bitte bestätige zuerst deine E-Mail-Adresse.";
  if (m.includes("password should be")) return "Das Passwort ist zu schwach (mindestens 8 Zeichen).";
  if (m.includes("rate limit")) return "Zu viele Versuche. Bitte warte einen Moment.";
  if (m.includes("row-level security") || m.includes("permission denied"))
    return "Dafür fehlt dir die Berechtigung.";
  if (m.includes("fetch failed") || m.includes("network")) return "Keine Verbindung zum Server.";
  // Eigene, bereits deutschsprachige Datenbankmeldungen unverändert weitergeben
  return message;
}
