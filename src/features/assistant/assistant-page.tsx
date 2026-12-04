"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, History, Loader2, Mic, MicOff, Plus, SendHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess, type PermissionMap } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { decideAction, deleteConversation, sendMessage } from "./actions";
import type { ChatAction, ConversationDetail, ConversationSummary } from "./data";
import { PROPOSAL_LABELS } from "./proposals";
import { useSpeech } from "./use-speech";

const ACTION_STATUS: Record<Exclude<ChatAction["status"], "pending">, { label: string; tone: "success" | "neutral" | "danger" }> = {
  confirmed: { label: "Übernommen", tone: "success" },
  rejected: { label: "Verworfen", tone: "neutral" },
  failed: { label: "Fehlgeschlagen", tone: "danger" },
};

function suggestions(p: PermissionMap, isChild: boolean): string[] {
  const out: string[] = [];
  if (hasAccess(p.calendar, "read")) out.push("Was steht morgen an?");
  if (hasAccess(p.meals, "read")) out.push(isChild ? "Was gibt es heute zu essen?" : "Was kochen wir diese Woche?");
  if (hasAccess(p.shopping, "write")) out.push("Setz Milch und Brot auf die Einkaufsliste");
  if (hasAccess(p.household, "read")) out.push(isChild ? "Welche Aufgaben habe ich heute?" : "Welche Aufgaben sind überfällig?");
  if (hasAccess(p.documents, "read")) out.push("Welche Rechnungen sind bald fällig?");
  if (hasAccess(p.finance, "read")) out.push("Wie viel haben wir diesen Monat für Lebensmittel ausgegeben?");
  if (hasAccess(p.trips, "read")) out.push("Wohin könnten wir am Wochenende bei dem Wetter?");
  return out.slice(0, 5);
}

export function AssistantPage({
  conversations,
  conversation,
  usage,
}: {
  conversations: ConversationSummary[];
  conversation: ConversationDetail | null;
  usage: { used: number; limit: number };
}) {
  const router = useRouter();
  const toast = useToast();
  const { me, permissions } = useFamily();
  const [text, setText] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech((value, final) => {
    setText(value);
    if (final) inputRef.current?.focus();
  });

  const messages = conversation?.messages ?? [];
  const actions = conversation?.actions ?? [];
  const limitReached = usage.used >= usage.limit;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pendingText]);

  const send = (value: string) => {
    const q = value.trim();
    if (!q || sending) return;
    setPendingText(q);
    setText("");
    startSend(async () => {
      const res = await sendMessage({ conversationId: conversation?.id ?? null, text: q });
      if (res.ok && res.conversationId) {
        if (res.conversationId !== conversation?.id) router.push(`/assistent?c=${res.conversationId}`);
        else router.refresh();
      } else {
        setText(q);
        toast(res.error ?? "Senden fehlgeschlagen", "error");
      }
      setPendingText(null);
    });
  };

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col lg:min-h-[calc(100dvh-4rem)]">
      <PageHeader
        title="Assistent"
        description={conversation ? conversation.title : "Fragen zu Terminen, Essen, Einkauf und mehr"}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setHistoryOpen(true)} aria-label="Verlauf anzeigen">
              <History className="size-4" aria-hidden /> <span className="hidden sm:inline">Verlauf</span>
            </Button>
            {conversation && (
              <Button size="sm" asChild>
                <Link href="/assistent">
                  <Plus className="size-4" aria-hidden /> Neu
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <div className="flex-1">
        {messages.length === 0 && !pendingText ? (
          <Card className="p-2">
            <EmptyState
              icon={Sparkles}
              title={`Hallo ${me.displayName}!`}
              description="Frag mich etwas zu eurem Familienalltag. Einträge schlage ich nur vor – gespeichert wird erst, wenn du bestätigst."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {suggestions(permissions, me.role === "child").map((s) => (
                    <Button key={s} size="sm" variant="outline" disabled={limitReached} onClick={() => send(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              }
            />
          </Card>
        ) : (
          <ol className="grid gap-3" aria-label="Gesprächsverlauf">
            {messages.map((m) => (
              <li key={m.id} className={cn("flex flex-col gap-2", m.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed",
                    m.role === "user" ? "rounded-br-md bg-primary text-primary-fg" : "rounded-bl-md bg-surface shadow-sm ring-1 ring-border",
                  )}
                >
                  {m.content}
                </div>
                {actions
                  .filter((a) => a.messageId === m.id)
                  .map((a) => (
                    <ActionCard key={a.id} action={a} onDone={() => router.refresh()} />
                  ))}
              </li>
            ))}
            {pendingText && (
              <>
                <li className="flex justify-end">
                  <div className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] text-primary-fg opacity-80">{pendingText}</div>
                </li>
                <li className="flex items-center gap-2 text-[14px] text-fg-muted" role="status">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Assistent denkt nach …
                </li>
              </>
            )}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] -mx-1 mt-4 bg-bg px-1 pb-1 pt-2 lg:bottom-0 lg:pb-4">
        <form
          className="flex items-end gap-2 rounded-2xl bg-surface p-2 shadow-md ring-1 ring-border"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <textarea
            ref={inputRef}
            aria-label="Frage an den Assistenten"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={1}
            maxLength={2000}
            disabled={limitReached}
            placeholder={limitReached ? "Tageslimit erreicht" : speech.listening ? "Ich höre zu …" : "Frag etwas …"}
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-[16px] outline-none placeholder:text-fg-subtle [field-sizing:content]"
          />
          {speech.supported && (
            <Button
              type="button"
              size="icon"
              variant={speech.listening ? "danger" : "ghost"}
              onClick={speech.listening ? speech.stop : speech.start}
              disabled={limitReached || sending}
              aria-label={speech.listening ? "Spracheingabe beenden" : "Spracheingabe starten"}
              aria-pressed={speech.listening}
            >
              {speech.listening ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            </Button>
          )}
          <Button type="submit" size="icon" disabled={!text.trim() || sending || limitReached} aria-label="Senden">
            {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <SendHorizontal className="size-5" aria-hidden />}
          </Button>
        </form>
        <p className="mt-1.5 px-2 text-[12px] text-fg-subtle">
          {speech.error ? (
            <span className="text-danger" role="alert">
              {speech.error}
            </span>
          ) : speech.listening ? (
            "Spracherkennung über deinen Browser (z. B. Apple oder Google)."
          ) : (
            <>
              🔌 Externe KI (Anthropic): Deine Frage und die dafür nötigen Familiendaten werden zur Beantwortung übertragen. Heute {usage.used} von {usage.limit} Fragen.
            </>
          )}
        </p>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent title="Verlauf" description="Deine Gespräche sind nur für dich sichtbar.">
          <HistoryList conversations={conversations} activeId={conversation?.id ?? null} onNavigate={() => setHistoryOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ActionCard({ action, onDone }: { action: ChatAction; onDone: () => void }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<"yes" | "no" | null>(null);
  const decide = (confirm: boolean) => {
    setWhich(confirm ? "yes" : "no");
    start(async () => {
      const res = await decideAction(action.id, confirm);
      if (res.error) toast(res.error, "error");
      else toast(res.message ?? "Erledigt");
      onDone();
    });
  };
  return (
    <div className="w-full max-w-[88%] rounded-xl border border-accent-ai/40 bg-accent-ai/5 p-3" aria-label={`Vorschlag ${PROPOSAL_LABELS[action.kind]}`}>
      <p className="text-[12px] font-semibold uppercase tracking-wide text-accent-ai">Vorschlag · {PROPOSAL_LABELS[action.kind]}</p>
      <p className="mt-1 text-[15px]">{action.summary}</p>
      {action.status === "pending" ? (
        <div className="mt-2.5 flex gap-2">
          <Button size="sm" onClick={() => decide(true)} loading={pending && which === "yes"} disabled={pending}>
            <Check className="size-4" aria-hidden /> Übernehmen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => decide(false)} loading={pending && which === "no"} disabled={pending}>
            <X className="size-4" aria-hidden /> Verwerfen
          </Button>
        </div>
      ) : (
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone={ACTION_STATUS[action.status].tone}>
            {action.status === "confirmed" ? <Check className="size-3" aria-hidden /> : action.status === "failed" ? <X className="size-3" aria-hidden /> : null}
            {ACTION_STATUS[action.status].label}
          </Badge>
          {action.status === "failed" && action.resultMessage && <span className="text-[13px] text-danger">{action.resultMessage}</span>}
        </p>
      )}
    </div>
  );
}

function HistoryList({ conversations, activeId, onNavigate }: { conversations: ConversationSummary[]; activeId: string | null; onNavigate: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (conversations.length === 0) return <p className="py-6 text-center text-sm text-fg-muted">Noch keine Gespräche.</p>;
  return (
    <ul className="grid gap-1">
      {conversations.map((c) => (
        <li key={c.id} className={cn("flex items-center gap-2 rounded-lg pr-1", c.id === activeId && "bg-surface-2")}>
          <Link href={`/assistent?c=${c.id}`} onClick={onNavigate} className="min-w-0 flex-1 px-3 py-2.5">
            <span className="block truncate text-[15px]">{c.title}</span>
            <span className="block text-[12px] text-fg-muted">
              {new Date(c.updatedAt).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
          </Link>
          {confirmId === c.id ? (
            <Button
              size="sm"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteConversation(c.id);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    setConfirmId(null);
                    if (c.id === activeId) router.push("/assistent");
                    else router.refresh();
                  }
                })
              }
            >
              Löschen?
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmId(c.id)} aria-label={`Gespräch „${c.title}“ löschen`}>
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
