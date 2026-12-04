import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import type { ProposalKind } from "./proposals";

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ChatAction {
  id: string;
  messageId: string | null;
  kind: ProposalKind;
  summary: string;
  status: "pending" | "confirmed" | "rejected" | "failed";
  resultMessage: string | null;
}

export async function loadConversations(ctx: FamilyContext): Promise<ConversationSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, updated_at")
    .eq("family_id", ctx.family.id)
    .eq("member_id", ctx.member.id)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updated_at }));
}

export async function loadConversation(ctx: FamilyContext, id: string) {
  const supabase = await createClient();
  const { data: conversation } = await supabase.from("ai_conversations").select("id, title").eq("id", id).eq("member_id", ctx.member.id).maybeSingle();
  if (!conversation) return null;
  const [{ data: messages, error: mErr }, { data: actions, error: aErr }] = await Promise.all([
    supabase.from("ai_messages").select("id, role, content, created_at").eq("conversation_id", id).order("created_at"),
    supabase.from("ai_actions").select("id, message_id, kind, summary, status, result_message").eq("conversation_id", id).order("created_at"),
  ]);
  if (mErr) throw mErr;
  if (aErr) throw aErr;
  return {
    id: conversation.id,
    title: conversation.title,
    messages: messages.map((m): ChatMessage => ({ id: m.id, role: m.role as ChatMessage["role"], content: m.content, createdAt: m.created_at })),
    actions: actions.map(
      (a): ChatAction => ({
        id: a.id,
        messageId: a.message_id,
        kind: a.kind as ProposalKind,
        summary: a.summary,
        status: a.status as ChatAction["status"],
        resultMessage: a.result_message,
      }),
    ),
  };
}
export type ConversationDetail = NonNullable<Awaited<ReturnType<typeof loadConversation>>>;

export async function loadUsage(ctx: FamilyContext) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ai_requests_today", { p_family_id: ctx.family.id });
  return { used: data ?? 0, limit: ctx.family.ai_daily_limit };
}
