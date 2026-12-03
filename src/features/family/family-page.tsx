"use client";

import { useCallback, useState, useTransition } from "react";
import { Cake, ChevronRight, LogOut, UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useFamily, type ClientFamilyMember } from "@/components/layout/family-provider";
import { formatShortDate, parsePlainDate, todayIn, upcomingBirthdays } from "@/lib/dates";
import { ROLE_LABELS, hasAccess } from "@/lib/modules";
import { leaveFamily } from "./actions";
import { Invitations, type InvitationView } from "./invitations";
import { MemberForm } from "./member-form";

export function FamilyPage({ invitations, siteUrl }: { invitations: InvitationView[] | null; siteUrl: string }) {
  const { members, me, permissions, family } = useFamily();
  const toast = useToast();
  const canManage = hasAccess(permissions.family, "write");
  const isAdmin = me.role === "admin";
  const [editing, setEditing] = useState<ClientFamilyMember | "new" | null>(null);
  const [leaving, startLeave] = useTransition();
  const close = useCallback(() => setEditing(null), []);

  const today = todayIn(family.timezone);
  const ageOf = (m: ClientFamilyMember) => {
    if (!m.birthday) return null;
    const next = upcomingBirthdays([m], (x) => x.birthday, today)[0];
    return next.daysUntil === 0 ? next.turnsAge : next.turnsAge - 1;
  };

  const editable = (m: ClientFamilyMember) => canManage || m.id === me.id;

  return (
    <div className="grid gap-8">
      <div>
        <PageHeader
          title="Familie"
          description={`${members.length} ${members.length === 1 ? "Mitglied" : "Mitglieder"}`}
          actions={
            canManage && (
              <Button onClick={() => setEditing("new")}>
                <UserPlus className="size-4" aria-hidden /> <span className="hidden sm:inline">Mitglied</span> hinzufügen
              </Button>
            )
          }
        />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => {
            const age = ageOf(m);
            const content = (
              <>
                <Avatar name={m.displayName} color={m.color} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[16px] font-semibold">{m.displayName}</p>
                    {m.id === me.id && <Badge tone="info">Du</Badge>}
                  </div>
                  <p className="text-sm text-fg-muted">
                    {ROLE_LABELS[m.role]}
                    {age !== null && ` · ${age} Jahre`}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg-subtle">
                    {m.birthday && (
                      <span className="inline-flex items-center gap-1">
                        <Cake className="size-3.5" aria-hidden /> {formatShortDate(parsePlainDate(m.birthday))}
                      </span>
                    )}
                    <span>{m.hasAccount ? "Mit Konto" : "Ohne Konto"}</span>
                  </div>
                </div>
                {editable(m) && <ChevronRight className="size-5 text-fg-subtle" aria-hidden />}
              </>
            );
            return (
              <Card key={m.id} className="overflow-hidden">
                {editable(m) ? (
                  <button type="button" onClick={() => setEditing(m)} className="flex w-full items-center gap-4 p-4 text-left hover:bg-surface-2/50">
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-4 p-4">{content}</div>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {canManage && invitations && <Invitations invitations={invitations} siteUrl={siteUrl} isAdmin={isAdmin} />}

      <div className="border-t border-border pt-6">
        <Button
          variant="ghost"
          className="text-danger"
          loading={leaving}
          onClick={() => {
            if (!confirm(`Möchtest du „${family.name}“ wirklich verlassen?`)) return;
            startLeave(async () => {
              const res = await leaveFamily();
              if (res?.error) toast(res.error, "error");
            });
          }}
        >
          <LogOut className="size-4" aria-hidden /> Familie verlassen
        </Button>
      </div>

      <Sheet open={editing !== null} onOpenChange={(o) => !o && close()}>
        {editing !== null && (
          <SheetContent title={editing === "new" ? "Mitglied hinzufügen" : editing.displayName}>
            <MemberForm
              key={editing === "new" ? "new" : editing.id}
              member={editing === "new" ? undefined : editing}
              canManage={canManage}
              isAdmin={isAdmin}
              isSelf={editing !== "new" && editing.id === me.id}
              onDone={close}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
