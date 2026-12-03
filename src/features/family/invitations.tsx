"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Check, Link2, Share2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { initialActionState } from "@/lib/actions/types";
import { ROLE_LABELS, type FamilyRole } from "@/lib/modules";
import { createInvitation, deleteInvitation } from "./actions";

export interface InvitationView {
  id: string;
  code: string;
  role: FamilyRole;
  memberName: string | null;
  expiresAt: string;
}

export function Invitations({ invitations, siteUrl, isAdmin }: { invitations: InvitationView[]; siteUrl: string; isAdmin: boolean }) {
  const { members } = useFamily();
  const toast = useToast();
  const [state, action, pending] = useActionState(createInvitation, initialActionState);
  const [copied, setCopied] = useState<string | null>(null);
  const [revoking, startRevoke] = useTransition();
  const placeholders = members.filter((m) => !m.hasAccount);

  useEffect(() => {
    if (state.ok) toast(state.message ?? "Erstellt");
    else if (state.error) toast(state.error, "error");
  }, [state, toast]);

  const linkFor = (code: string) => `${siteUrl}/einladung/${code}`;

  const share = async (inv: InvitationView) => {
    const url = linkFor(inv.code);
    const text = `Tritt unserer Familie in Family Hub bei. Code: ${inv.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Einladung zu Family Hub", text, url });
        return;
      } catch {
        /* abgebrochen → kopieren */
      }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    setCopied(inv.id);
    toast("Einladungslink kopiert");
    setTimeout(() => setCopied(null), 2000);
  };

  const roleOptions: FamilyRole[] = isAdmin ? ["parent", "child", "caregiver", "admin"] : ["parent", "child", "caregiver"];

  return (
    <section id="einladungen" className="scroll-mt-20">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">Einladungen</h2>
      <Card className="p-4 sm:p-5">
        <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Rolle" htmlFor="inv-role">
            <Select id="inv-role" name="role" defaultValue="parent">
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Verknüpfen mit" htmlFor="inv-member">
            <Select id="inv-member" name="memberId" defaultValue="">
              <option value="">Neues Mitglied</option>
              {placeholders.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} (ohne Konto)
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" loading={pending}>
            <Link2 className="size-4" aria-hidden /> Einladung erstellen
          </Button>
        </form>

        <div className="mt-5 border-t border-border pt-4">
          {invitations.length === 0 ? (
            <EmptyState icon={Link2} title="Keine offenen Einladungen" description="Erstelle eine Einladung und teile den Link oder Code." />
          ) : (
            <ul className="grid gap-2">
              {invitations.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-2/60 px-3 py-2.5">
                  <code className="font-mono text-[15px] font-semibold tracking-[0.15em]">{inv.code}</code>
                  <Badge>{ROLE_LABELS[inv.role]}</Badge>
                  {inv.memberName && <span className="text-[13px] text-fg-muted">für {inv.memberName}</span>}
                  <span className="text-[12px] text-fg-subtle">
                    bis {new Date(inv.expiresAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                  </span>
                  <div className="ml-auto flex gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => share(inv)} aria-label="Einladung teilen">
                      {copied === inv.id ? <Check className="size-4 text-success" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={revoking}
                      aria-label="Einladung widerrufen"
                      onClick={() =>
                        startRevoke(async () => {
                          const res = await deleteInvitation(inv.id);
                          if (res.error) toast(res.error, "error");
                          else toast(res.message ?? "Widerrufen");
                        })
                      }
                    >
                      <X className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </section>
  );
}
