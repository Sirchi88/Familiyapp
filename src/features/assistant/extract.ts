"use server";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext } from "@/lib/family/context";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { isValidStoragePath } from "@/features/documents/kinds";
import { AI_FALLBACK_BETA, AI_MODEL, getAnthropic, isAiConfigured } from "./config";
import { EXTRACT_MEDIA_TYPES, extractionSchema, normalizeExtraction, type DocumentSuggestion } from "./extraction";

/**
 * 🔌 Liest ein hochgeladenes Dokument (PDF/Foto) mit der KI aus und liefert
 * VORSCHLÄGE für das Formular. Gespeichert wird erst, wenn die Person das
 * Formular selbst abschickt.
 */
export async function extractDocument(path: string): Promise<{ suggestion?: DocumentSuggestion; error?: string }> {
  const ctx = await getFamilyContext();
  if (!hasAccess(ctx.permissions.ai, "read") || !hasAccess(ctx.permissions.documents, "write")) return { error: "Dafür fehlt dir die Berechtigung." };
  if (!isAiConfigured()) return { error: "Der KI-Assistent ist noch nicht eingerichtet." };
  if (!isValidStoragePath(path, ctx.family.id)) return { error: "Ungültige Datei." };

  const supabase = await createClient();
  const { data: used } = await supabase.rpc("ai_requests_today", { p_family_id: ctx.family.id });
  if ((used ?? 0) >= ctx.family.ai_daily_limit) return { error: "Das KI-Tageslimit eurer Familie ist erreicht." };

  const { data: blob, error } = await supabase.storage.from("documents").download(path);
  if (error || !blob) return { error: "Datei konnte nicht geladen werden." };
  const mediaType = blob.type as (typeof EXTRACT_MEDIA_TYPES)[number];
  if (!EXTRACT_MEDIA_TYPES.includes(mediaType)) return { error: "Dieses Format kann die KI nicht lesen (bitte PDF, JPG, PNG oder WebP)." };
  const data = Buffer.from(await blob.arrayBuffer()).toString("base64");

  const today = formatPlainDate(todayIn(ctx.family.timezone));
  const members = ctx.members.filter((m) => m.is_active && m.role !== "caregiver").map((m) => m.display_name);
  const file: Anthropic.Beta.BetaContentBlockParam =
    mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: mediaType, data } };

  try {
    const response = await getAnthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: [AI_FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(extractionSchema) },
      messages: [
        {
          role: "user",
          content: [
            file,
            {
              type: "text",
              text: `Lies dieses Dokument einer Familie aus (heute ist ${today}). Familienmitglieder: ${members.join(", ")}.
Gib nur Angaben zurück, die im Dokument stehen – nichts schätzen oder erfinden; fehlende Felder sind null.
- title: kurzer deutscher Titel (z. B. „Rechnung Zahnarzt“, „Impfpass Mia“, „Kfz-Versicherung“)
- kind: passende Art
- issuer: Aussteller/Anbieter/Praxis
- document_date: Ausstellungs-/Rechnungsdatum (JJJJ-MM-TT)
- due_date: Zahlungsziel, nächster Impftermin, Ablaufdatum oder Vertragsende (JJJJ-MM-TT), nur wenn angegeben
- due_note: wofür das Fälligkeitsdatum gilt (kurz)
- amount: Gesamtbetrag in Euro (nur bei Rechnungen)
- member_name: betroffenes Familienmitglied, nur wenn der Name eindeutig im Dokument steht`,
            },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return { error: "Das Dokument konnte nicht ausgelesen werden." };
    const suggestion = normalizeExtraction(response.parsed_output, ctx.members.filter((m) => m.is_active).map((m) => ({ id: m.id, name: m.display_name })));
    return { suggestion };
  } catch (e) {
    console.error("KI-Auslesen:", e instanceof Error ? e.message : e);
    if (e instanceof Anthropic.RateLimitError) return { error: "Die KI ist gerade ausgelastet. Bitte gleich noch einmal versuchen." };
    if (e instanceof Anthropic.AuthenticationError) return { error: "Der KI-Schlüssel ist ungültig. Bitte den Administrator informieren." };
    return { error: "Das Dokument konnte nicht ausgelesen werden." };
  }
}
