"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, Download, ExternalLink, FileText, Paperclip, Pencil, Plus, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { FilterChips } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { dayLabel } from "@/features/calendar/view-utils";
import { bookInvoice, getDocumentUrl, setPaid } from "./actions";
import type { DocumentView } from "./data";
import { DocumentForm } from "./document-form";
import { DOCUMENT_KINDS, DUE_LABELS, KIND_EMOJI, KIND_LABELS, dueStatus, dueText, formatBytes, type DocumentKind } from "./kinds";

type Filter = "all" | "due" | DocumentKind;
type SheetState = { mode: "form"; doc?: DocumentView; kind?: DocumentKind } | { mode: "detail"; doc: DocumentView } | null;

export function DocumentsPage({
  documents,
  today,
  contracts,
  expenseCategories,
  aiEnabled = false,
}: {
  aiEnabled?: boolean;
  documents: DocumentView[];
  today: string;
  contracts: { id: string; name: string }[];
  expenseCategories: { id: string; name: string; key: string | null }[];
}) {
  const router = useRouter();
  const { permissions, members } = useFamily();
  const canWrite = hasAccess(permissions.documents, "write");
  const [sheet, setSheet] = useState<SheetState>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const memberName = new Map(members.map((m) => [m.id, m.displayName]));
  const close = () => {
    setSheet(null);
    router.refresh();
  };

  const due = documents
    .map((d) => ({ d, s: dueStatus(d, today) }))
    .filter((x): x is { d: DocumentView; s: NonNullable<typeof x.s> } => x.s !== null && x.s.level !== "later")
    .sort((a, b) => a.s.days - b.s.days);
  const usedKinds = DOCUMENT_KINDS.filter((k) => documents.some((d) => d.kind === k));
  const q = query.trim().toLowerCase();
  const list = documents.filter(
    (d) =>
      (filter === "all" || (filter === "due" ? due.some((x) => x.d.id === d.id) : d.kind === filter)) &&
      (!q || [d.title, d.issuer ?? "", d.notes ?? "", d.file?.name ?? "", memberName.get(d.memberId ?? "") ?? "", KIND_LABELS[d.kind]].some((s) => s.toLowerCase().includes(q))),
  );

  return (
    <div>
      <PageHeader
        title="Dokumente"
        description={documents.length ? `${documents.length} abgelegt` : "Verträge, Impfpässe, Rechnungen"}
        actions={
          canWrite && (
            <Button size="sm" onClick={() => setSheet({ mode: "form" })}>
              <Plus className="size-4" aria-hidden /> Dokument
            </Button>
          )
        }
      />

      {documents.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="Noch keine Dokumente"
            description="Legt Verträge, Impfpässe und Rechnungen ab – als PDF oder Foto. Mit Fälligkeit erinnert die App rechtzeitig."
            action={
              canWrite && (
                <div className="flex flex-wrap justify-center gap-2">
                  {(["contract", "vaccination", "invoice"] as const).map((k) => (
                    <Button key={k} size="sm" variant="outline" onClick={() => setSheet({ mode: "form", kind: k })}>
                      {KIND_EMOJI[k]} {KIND_LABELS[k]}
                    </Button>
                  ))}
                </div>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {due.length > 0 && (
            <section aria-label="Fällig und Erinnerungen">
              <h2 className="mb-1.5 flex items-center gap-1.5 px-1 text-[13px] font-medium text-fg-muted">
                <Bell className="size-3.5" aria-hidden /> Fällig & Erinnerungen
              </h2>
              <Card className="divide-y divide-border">
                {due.map(({ d, s }) => (
                  <button key={d.id} type="button" onClick={() => setSheet({ mode: "detail", doc: d })} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                    {s.level === "overdue" ? <AlertTriangle className="size-5 shrink-0 text-danger" aria-hidden /> : <Bell className="size-5 shrink-0 text-warning" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{d.title}</span>
                      <span className="block truncate text-[12px] text-fg-muted">
                        {DUE_LABELS[d.kind]} {dayLabel(d.dueDate!, { day: "numeric", month: "long" })}
                        {d.dueNote && ` · ${d.dueNote}`}
                        {d.kind === "invoice" && d.amount ? ` · ${formatEuro(d.amount)}` : ""}
                      </span>
                    </span>
                    <span className={cn("shrink-0 text-[13px] font-medium", s.level === "overdue" ? "text-danger" : "text-warning")}>{dueText(d.kind, s.days)}</span>
                  </button>
                ))}
              </Card>
            </section>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input aria-label="Dokumente durchsuchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen (Titel, Anbieter, Person …)" />
          </div>
          <FilterChips
            label="Nach Art filtern"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all" as Filter, label: "Alle" },
              ...(due.length ? [{ value: "due" as Filter, label: `Fällig (${due.length})` }] : []),
              ...usedKinds.map((k) => ({ value: k as Filter, label: KIND_LABELS[k] })),
            ]}
          />
          {list.length === 0 ? (
            <p className="py-6 text-center text-sm text-fg-muted">Keine passenden Dokumente.</p>
          ) : (
            <Card className="divide-y divide-border">
              {list.map((d) => {
                const s = dueStatus(d, today);
                return (
                  <button key={d.id} type="button" onClick={() => setSheet({ mode: "detail", doc: d })} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-xl" aria-hidden>
                      {KIND_EMOJI[d.kind]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-medium">{d.title}</span>
                        {d.file && <Paperclip className="size-3.5 shrink-0 text-fg-subtle" aria-label="mit Datei" />}
                        {d.shareWithCaregivers && <Users className="size-3.5 shrink-0 text-fg-subtle" aria-label="für Betreuung freigegeben" />}
                      </span>
                      <span className="block truncate text-[12px] text-fg-muted">
                        {[KIND_LABELS[d.kind], d.memberId ? memberName.get(d.memberId) : null, d.issuer, d.kind === "invoice" && d.amount ? formatEuro(d.amount) : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {d.kind === "invoice" && d.amount !== null && <Badge tone={d.paid ? "success" : "warning"}>{d.paid ? "bezahlt" : "offen"}</Badge>}
                    {s && s.level !== "later" && d.kind !== "invoice" && <Badge tone={s.level === "overdue" ? "danger" : "warning"}>{dueText(d.kind, s.days)}</Badge>}
                  </button>
                );
              })}
            </Card>
          )}
        </div>
      )}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet?.mode === "form" && (
          <SheetContent title={sheet.doc ? "Dokument bearbeiten" : "Dokument ablegen"}>
            <DocumentForm doc={sheet.doc} contracts={contracts} initialKind={sheet.kind} aiEnabled={aiEnabled} onDone={close} />
          </SheetContent>
        )}
        {sheet?.mode === "detail" && (
          <SheetContent title={sheet.doc.title} description={KIND_LABELS[sheet.doc.kind]}>
            <DocumentDetail
              doc={sheet.doc}
              today={today}
              canWrite={canWrite}
              memberName={sheet.doc.memberId ? (memberName.get(sheet.doc.memberId) ?? null) : null}
              contractName={contracts.find((c) => c.id === sheet.doc.recurringId)?.name ?? null}
              expenseCategories={expenseCategories}
              onEdit={() => setSheet({ mode: "form", doc: sheet.doc })}
              onChanged={close}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function DocumentDetail({
  doc,
  today,
  canWrite,
  memberName,
  contractName,
  expenseCategories,
  onEdit,
  onChanged,
}: {
  doc: DocumentView;
  today: string;
  canWrite: boolean;
  memberName: string | null;
  contractName: string | null;
  expenseCategories: { id: string; name: string; key: string | null }[];
  onEdit: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const { permissions } = useFamily();
  const [pending, start] = useTransition();
  const [opening, setOpening] = useState(false);
  const canBook = canWrite && hasAccess(permissions.finance, "write") && doc.kind === "invoice" && doc.amount !== null && !doc.transactionId;
  const [categoryId, setCategoryId] = useState(expenseCategories.find((c) => c.key === "other")?.id ?? expenseCategories[0]?.id ?? "");
  const s = dueStatus(doc, today);

  const open = async (download: boolean) => {
    // Fenster sofort öffnen (Popup-Blocker auf dem iPhone), dann Link setzen
    const win = download ? null : window.open("", "_blank");
    setOpening(true);
    const res = await getDocumentUrl(doc.id, download);
    setOpening(false);
    if (!res.url) {
      win?.close();
      return toast(res.error ?? "Datei kann nicht geöffnet werden", "error");
    }
    if (win) win.location.href = res.url;
    else window.location.href = res.url;
  };

  const rows: [string, string | null][] = [
    ["Gehört zu", memberName ?? "Familie"],
    [doc.kind === "invoice" ? "Rechnungssteller" : "Aussteller", doc.issuer],
    ["Datum", doc.documentDate ? dayLabel(doc.documentDate, { day: "numeric", month: "long", year: "numeric" }) : null],
    [DUE_LABELS[doc.kind], doc.dueDate ? `${dayLabel(doc.dueDate, { day: "numeric", month: "long", year: "numeric" })}${doc.dueNote ? ` · ${doc.dueNote}` : ""}` : null],
    ["Betrag", doc.amount !== null ? `${formatEuro(doc.amount)}${doc.kind === "invoice" ? (doc.paid ? " · bezahlt" : " · offen") : ""}` : null],
    ["Fixkosten/Vertrag", contractName],
  ];

  return (
    <div className="grid gap-4">
      {s && s.level !== "later" && (
        <p className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-medium", s.level === "overdue" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning")}>
          <AlertTriangle className="size-4" aria-hidden /> {DUE_LABELS[doc.kind]}: {dueText(doc.kind, s.days)}
        </p>
      )}
      <dl className="grid gap-2 text-[14px]">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-2">
              <dt className="text-fg-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {doc.notes && <p className="whitespace-pre-line rounded-lg bg-surface-2 p-3 text-[14px]">{doc.notes}</p>}
      {doc.shareWithCaregivers && (
        <p className="flex items-center gap-1.5 text-[13px] text-fg-muted">
          <Users className="size-4" aria-hidden /> Für Betreuungspersonen freigegeben
        </p>
      )}

      {doc.file ? (
        <div className="grid gap-2 rounded-lg border border-border p-3">
          <p className="flex items-center gap-2 text-[14px]">
            <Paperclip className="size-4 shrink-0 text-fg-muted" aria-hidden />
            <span className="truncate">{doc.file.name}</span>
            {doc.file.size ? <span className="shrink-0 text-fg-muted">{formatBytes(doc.file.size)}</span> : null}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" onClick={() => open(false)} loading={opening}>
              <ExternalLink className="size-4" aria-hidden /> Öffnen
            </Button>
            <Button size="sm" variant="outline" onClick={() => open(true)} disabled={opening}>
              <Download className="size-4" aria-hidden /> Herunterladen
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-fg-muted">Keine Datei hinterlegt.</p>
      )}

      {canWrite && doc.kind === "invoice" && !doc.transactionId && (
        <div className="grid gap-2 rounded-lg bg-surface-2 p-3">
          {canBook ? (
            <>
              <p className="text-[14px] font-medium">Ins Haushaltsbuch übernehmen</p>
              <div className="flex gap-2">
                <Select aria-label="Kategorie" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="bg-surface">
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Button
                  className="shrink-0"
                  loading={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await bookInvoice(doc.id, categoryId || null);
                      if (res.error) toast(res.error, "error");
                      else {
                        toast(res.message ?? "Gebucht");
                        onChanged();
                      }
                    })
                  }
                >
                  Buchen
                </Button>
              </div>
            </>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="bg-surface"
            loading={pending && !canBook}
            onClick={() =>
              start(async () => {
                const res = await setPaid(doc.id, !doc.paid);
                if (res.error) toast(res.error, "error");
                else {
                  toast(res.message ?? "Gespeichert");
                  onChanged();
                }
              })
            }
          >
            {doc.paid ? "Wieder als offen markieren" : "Nur als bezahlt markieren"}
          </Button>
        </div>
      )}
      {doc.transactionId && <p className="text-[13px] text-fg-muted">Im Haushaltsbuch gebucht.</p>}

      {canWrite && (
        <Button variant="outline" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden /> Bearbeiten
        </Button>
      )}
    </div>
  );
}
