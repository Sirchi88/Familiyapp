"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import type { ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { formatLongDate, formatPlainDate, todayIn } from "@/lib/dates";
import { saveEvent } from "@/features/calendar/actions";
import { saveTask } from "@/features/household/actions";
import { addItemsToList } from "@/features/shopping/actions";
import { saveMealEntry } from "@/features/meals/actions";
import { saveTransaction } from "@/features/finance/actions";
import { AI_FALLBACK_BETA, AI_MODEL, getAnthropic, isAiConfigured } from "./config";
import { BASE_RULES, ageOn, buildContext, conversationTitle } from "./prompt";
import { PAYLOAD_SCHEMAS, PROPOSAL_KINDS, PROPOSAL_MODULE, PROPOSAL_LABELS, type ProposalKind } from "./proposals";
import { buildTools } from "./tools";

const DENIED: ActionState = { error: "Dafür fehlt dir die Berechtigung." };
const NOT_CONFIGURED: ActionState = { error: "Der KI-Assistent ist noch nicht eingerichtet." };
const HISTORY_LIMIT = 30;

async function requireAi(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.ai, "read") ? ctx : null;
}

function revalidateAssistant() {
  revalidatePath("/assistent");
}

/** Übersetzt API-Fehler in verständliche Meldungen (typisierte SDK-Fehler) */
function aiErrorMessage(error: unknown) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
    return "Der KI-Schlüssel ist ungültig oder gesperrt. Bitte den Administrator informieren.";
  if (error instanceof Anthropic.RateLimitError) return "Die KI ist gerade ausgelastet. Bitte gleich noch einmal versuchen.";
  if (error instanceof Anthropic.BadRequestError) return "Die Anfrage konnte nicht verarbeitet werden. Bitte anders formulieren.";
  if (error instanceof Anthropic.APIConnectionError) return "Keine Verbindung zur KI. Bitte später erneut versuchen.";
  if (error instanceof Anthropic.APIError) return "Die KI hat gerade ein Problem. Bitte später erneut versuchen.";
  return "Unerwarteter Fehler beim Assistenten.";
}

const messageInput = z.object({
  conversationId: z.string().uuid().nullish(),
  text: z.string().trim().min(1, "Bitte eine Frage eingeben.").max(2000, "Bitte kürzer fassen (max. 2000 Zeichen)."),
});

export interface SendResult extends ActionState {
  conversationId?: string;
}

export async function sendMessage(input: z.input<typeof messageInput>): Promise<SendResult> {
  const ctx = await requireAi();
  if (!ctx) return DENIED;
  if (!isAiConfigured()) return NOT_CONFIGURED;
  const parsed = messageInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { text } = parsed.data;
  const supabase = await createClient();

  // Kostenschutz: Tageslimit je Familie
  const { data: used } = await supabase.rpc("ai_requests_today", { p_family_id: ctx.family.id });
  if ((used ?? 0) >= ctx.family.ai_daily_limit)
    return { error: `Das Tageslimit eurer Familie (${ctx.family.ai_daily_limit} Fragen) ist erreicht. Morgen geht es weiter.` };

  // Gespräch anlegen oder fortsetzen
  let conversationId = parsed.data.conversationId ?? null;
  if (conversationId) {
    const { data } = await supabase.from("ai_conversations").select("id").eq("id", conversationId).maybeSingle();
    if (!data) return { error: "Gespräch nicht gefunden." };
  } else {
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({ family_id: ctx.family.id, member_id: ctx.member.id, title: conversationTitle(text) })
      .select("id")
      .single();
    if (error) return { error: "Gespräch konnte nicht angelegt werden." };
    conversationId = data.id;
  }

  // Verlauf (nur sichtbare Texte; Vorschläge mit Status als Hinweis)
  const [{ data: history }, { data: pastActions }] = await Promise.all([
    supabase.from("ai_messages").select("id, role, content").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(HISTORY_LIMIT),
    supabase.from("ai_actions").select("message_id, summary, status, kind").eq("conversation_id", conversationId),
  ]);
  const STATUS_TEXT = { pending: "wartet auf Bestätigung", confirmed: "übernommen", rejected: "verworfen", failed: "fehlgeschlagen" } as const;
  const messages: Anthropic.Beta.BetaMessageParam[] = (history ?? [])
    .reverse()
    .map((m) => {
      const notes = (pastActions ?? [])
        .filter((a) => a.message_id === m.id)
        .map((a) => `[Vorschlag ${PROPOSAL_LABELS[a.kind as ProposalKind]}: ${a.summary} – ${STATUS_TEXT[a.status as keyof typeof STATUS_TEXT]}]`);
      return { role: m.role as "user" | "assistant", content: [m.content, ...notes].join("\n") };
    });
  // Ältester Eintrag muss eine Nutzerfrage sein
  while (messages[0]?.role === "assistant") messages.shift();

  const { data: userMessage, error: insertError } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conversationId, family_id: ctx.family.id, role: "user", content: text })
    .select("id")
    .single();
  if (insertError) return { error: "Nachricht konnte nicht gespeichert werden." };
  messages.push({ role: "user", content: text });

  const todayDate = todayIn(ctx.family.timezone);
  const today = formatPlainDate(todayDate);
  const time = new Intl.DateTimeFormat("de-DE", { timeZone: ctx.family.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date());
  const session = { ctx, conversationId, today, proposals: [] as string[] };
  const tools = buildTools(session);
  const canPropose = tools.some((t) => t.name.startsWith("propose_"));

  let reply: string;
  let usage: { input: number; output: number } | null = null;
  try {
    const final = await getAnthropic().beta.messages.toolRunner({
      model: AI_MODEL,
      max_tokens: 16000,
      max_iterations: 8,
      thread: false,
      betas: [AI_FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      system: [
        { type: "text", text: BASE_RULES },
        {
          type: "text",
          text: buildContext({
            familyName: ctx.family.name,
            memberName: ctx.member.display_name,
            role: ctx.member.role,
            age: ageOn(ctx.member.birthday, today),
            today,
            weekday: formatLongDate(todayDate).split(",")[0],
            time,
            timezone: ctx.family.timezone,
            location: ctx.family.location_name,
            canPropose,
          }),
        },
      ],
      tools,
      messages,
    });
    usage = { input: final.usage.input_tokens, output: final.usage.output_tokens };
    const textOut = final.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (final.stop_reason === "refusal") reply = "Dabei kann ich leider nicht helfen.";
    else if (textOut) reply = textOut;
    else if (session.proposals.length) reply = "Ich habe dir unten einen Vorschlag vorbereitet. Bitte prüfen und mit „Übernehmen“ bestätigen.";
    else reply = "Das konnte ich gerade nicht beantworten. Magst du die Frage anders stellen?";
  } catch (error) {
    // Fehlgeschlagene Anfrage nicht im Verlauf lassen (zählt auch nicht zum Limit)
    await supabase.from("ai_messages").delete().eq("id", userMessage.id);
    if (session.proposals.length) await supabase.from("ai_actions").delete().in("id", session.proposals);
    if (!parsed.data.conversationId) await supabase.from("ai_conversations").delete().eq("id", conversationId);
    console.error("KI-Assistent:", error instanceof Error ? error.message : error);
    return { error: aiErrorMessage(error), conversationId: parsed.data.conversationId ?? undefined };
  }

  const { data: assistantMessage } = await supabase
    .from("ai_messages")
    .insert({
      conversation_id: conversationId,
      family_id: ctx.family.id,
      role: "assistant",
      content: reply.slice(0, 20000),
      input_tokens: usage?.input ?? null,
      output_tokens: usage?.output ?? null,
    })
    .select("id")
    .single();
  if (assistantMessage && session.proposals.length) {
    await supabase.from("ai_actions").update({ message_id: assistantMessage.id }).in("id", session.proposals);
  }
  await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  revalidateAssistant();
  return { ok: true, conversationId };
}

// ---------------------------------------------------------------------------
// Vorschläge bestätigen / verwerfen
// ---------------------------------------------------------------------------

async function runProposal(kind: ProposalKind, raw: unknown): Promise<ActionState> {
  switch (kind) {
    case "event": {
      const p = PAYLOAD_SCHEMAS.event.parse(raw);
      return saveEvent({ ...p, categoryId: null, recurrenceRule: null, ignoreConflicts: true });
    }
    case "task": {
      const p = PAYLOAD_SCHEMAS.task.parse(raw);
      return saveTask({ title: p.title, description: "", kind: "task", priority: p.priority, roomId: p.roomId, dueDate: p.dueDate, recurrenceRule: null, memberIds: p.memberIds });
    }
    case "shopping": {
      const p = PAYLOAD_SCHEMAS.shopping.parse(raw);
      return addItemsToList(p.items.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })));
    }
    case "meal": {
      const p = PAYLOAD_SCHEMAS.meal.parse(raw);
      return saveMealEntry({ date: p.date, slot: p.slot, recipeId: p.recipeId, title: p.title, servings: p.servings });
    }
    case "expense": {
      const p = PAYLOAD_SCHEMAS.expense.parse(raw);
      return saveTransaction({ date: p.date, kind: "expense", amount: p.amount, categoryId: p.categoryId, description: p.description });
    }
  }
}

export async function decideAction(id: string, confirm: boolean): Promise<ActionState> {
  const ctx = await requireAi();
  if (!ctx) return DENIED;
  if (!z.string().uuid().safeParse(id).success) return { error: "Unbekannter Vorschlag." };
  const supabase = await createClient();
  const { data: action } = await supabase.from("ai_actions").select("id, kind, payload, status").eq("id", id).maybeSingle();
  if (!action) return { error: "Vorschlag nicht gefunden." };
  if (action.status !== "pending") return { error: "Dieser Vorschlag wurde bereits bearbeitet." };
  const kind = action.kind as ProposalKind;
  if (!PROPOSAL_KINDS.includes(kind)) return { error: "Unbekannter Vorschlag." };

  // Status zuerst setzen (nur einmal ausführbar, auch bei Doppelklick)
  const { data: claimed } = await supabase
    .from("ai_actions")
    .update({ status: confirm ? "confirmed" : "rejected", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (!claimed?.length) return { error: "Dieser Vorschlag wurde bereits bearbeitet." };
  if (!confirm) {
    revalidateAssistant();
    return { ok: true, message: "Vorschlag verworfen" };
  }

  let result: ActionState;
  if (!hasAccess(ctx.permissions[PROPOSAL_MODULE[kind]], "write")) result = DENIED;
  else {
    try {
      result = await runProposal(kind, action.payload);
    } catch {
      result = { error: "Der Vorschlag ist unvollständig und kann nicht übernommen werden." };
    }
  }
  await supabase
    .from("ai_actions")
    .update({ status: result.error ? "failed" : "confirmed", result_message: (result.error ?? result.message ?? null)?.slice(0, 400) ?? null })
    .eq("id", id);
  revalidateAssistant();
  return result.error ? { error: result.error } : { ok: true, message: `${PROPOSAL_LABELS[kind]}: übernommen` };
}

export async function deleteConversation(id: string): Promise<ActionState> {
  const ctx = await requireAi();
  if (!ctx) return DENIED;
  if (!z.string().uuid().safeParse(id).success) return { error: "Unbekanntes Gespräch." };
  const supabase = await createClient();
  const { error } = await supabase.from("ai_conversations").delete().eq("id", id);
  if (error) return { error: "Gespräch konnte nicht gelöscht werden." };
  revalidateAssistant();
  return { ok: true, message: "Gespräch gelöscht" };
}
