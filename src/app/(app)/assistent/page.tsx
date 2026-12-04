import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AssistantPage } from "@/features/assistant/assistant-page";
import { isAiConfigured } from "@/features/assistant/config";
import { loadConversation, loadConversations, loadUsage } from "@/features/assistant/data";
import { requireModuleAccess } from "@/lib/family/context";

export const metadata: Metadata = { title: "Assistent" };

export default async function AssistentPage({ searchParams }: PageProps<"/assistent">) {
  const ctx = await requireModuleAccess("ai", "read");
  if (!isAiConfigured()) {
    const isAdmin = ctx.member.role === "admin";
    return (
      <div>
        <PageHeader title="Assistent" description="KI-Assistent für eure Familie" />
        <Card>
          <EmptyState
            icon={KeyRound}
            title="KI-Assistent ist noch nicht eingerichtet"
            description={
              isAdmin
                ? "🔌 Externe Integration: Hinterlege einmalig einen API-Schlüssel von Anthropic als serverseitige Umgebungsvariable ANTHROPIC_API_KEY beim Hoster (z. B. Vercel) und starte die App neu. Anleitung: docs/SETUP.md."
                : "Ein Administrator eurer Familie muss den Assistenten einmalig einrichten."
            }
          />
        </Card>
      </div>
    );
  }
  const sp = await searchParams;
  const id = typeof sp.c === "string" && /^[0-9a-f-]{36}$/.test(sp.c) ? sp.c : null;
  const [conversations, conversation, usage] = await Promise.all([loadConversations(ctx), id ? loadConversation(ctx, id) : null, loadUsage(ctx)]);
  return <AssistantPage key={conversation?.id ?? "neu"} conversations={conversations} conversation={conversation} usage={usage} />;
}
