"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FileUp, Loader2, Paperclip, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { createClient } from "@/lib/supabase/client";
import { parseAmount } from "@/lib/money";
import { extractDocument } from "@/features/assistant/extract";
import { EXTRACT_MEDIA_TYPES } from "@/features/assistant/extraction";
import { deleteDocument, discardUpload, saveDocument } from "./actions";
import type { DocumentView } from "./data";
import { DOCUMENT_KINDS, DUE_LABELS, KIND_EMOJI, KIND_LABELS, checkFile, formatBytes, safeFileName, type DocumentKind } from "./kinds";

type FileState = { path: string; name: string; type: string; size: number; fresh: boolean } | null;

export function DocumentForm({
  doc,
  contracts,
  initialKind,
  aiEnabled = false,
  onDone,
}: {
  doc?: DocumentView;
  contracts: { id: string; name: string }[];
  initialKind?: DocumentKind;
  /** KI-Auslesen anbieten (Schlüssel hinterlegt und Recht vorhanden) */
  aiEnabled?: boolean;
  onDone: () => void;
}) {
  const toast = useToast();
  const { family, members } = useFamily();
  const [title, setTitle] = useState(doc?.title ?? "");
  const [kind, setKind] = useState<DocumentKind>(doc?.kind ?? initialKind ?? "contract");
  const [memberId, setMemberId] = useState(doc?.memberId ?? "");
  const [issuer, setIssuer] = useState(doc?.issuer ?? "");
  const [documentDate, setDocumentDate] = useState(doc?.documentDate ?? "");
  const [dueDate, setDueDate] = useState(doc?.dueDate ?? "");
  const [dueNote, setDueNote] = useState(doc?.dueNote ?? "");
  const [amount, setAmount] = useState(doc?.amount ? doc.amount.toFixed(2).replace(".", ",") : "");
  const [paid, setPaid] = useState(doc?.paid ?? false);
  const [recurringId, setRecurringId] = useState(doc?.recurringId ?? "");
  const [notes, setNotes] = useState(doc?.notes ?? "");
  const [share, setShare] = useState(doc?.shareWithCaregivers ?? false);
  const [file, setFile] = useState<FileState>(doc?.file ? { path: doc.file.path, name: doc.file.name, type: doc.file.type ?? "", size: doc.file.size ?? 0, fresh: false } : null);
  const [fileChanged, setFileChanged] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const canExtract = aiEnabled && file !== null && (EXTRACT_MEDIA_TYPES as readonly string[]).includes(file.type);

  const extract = async () => {
    if (!file) return;
    setExtracting(true);
    const res = await extractDocument(file.path);
    setExtracting(false);
    if (!res.suggestion) return toast(res.error ?? "Auslesen fehlgeschlagen", "error");
    const s = res.suggestion;
    setTitle(s.title);
    setKind(s.kind);
    if (s.issuer) setIssuer(s.issuer);
    if (s.documentDate) setDocumentDate(s.documentDate);
    if (s.dueDate) setDueDate(s.dueDate);
    if (s.dueNote) setDueNote(s.dueNote);
    if (s.amount !== null) setAmount(s.amount.toFixed(2).replace(".", ","));
    if (s.memberId) setMemberId(s.memberId);
    toast("Vorschlag der KI eingetragen – bitte prüfen");
  };
  const hasCaregivers = members.some((m) => m.role === "caregiver" && m.isActive);

  // Formular ohne Speichern geschlossen → frisch hochgeladene Datei wieder entfernen
  const pendingUpload = useRef<string | null>(null);
  useEffect(() => {
    pendingUpload.current = file?.fresh ? file.path : null;
  }, [file]);
  useEffect(
    () => () => {
      if (pendingUpload.current) void discardUpload(pendingUpload.current);
    },
    [],
  );

  const upload = async (f: File | undefined) => {
    if (!f) return;
    const problem = checkFile(f);
    if (problem) return setErrors({ file: problem });
    setErrors({});
    setUploading(true);
    const path = `${family.id}/${crypto.randomUUID()}/${safeFileName(f.name)}`;
    const { error } = await createClient().storage.from("documents").upload(path, f, { contentType: f.type, upsert: false });
    setUploading(false);
    if (error) return setErrors({ file: "Hochladen fehlgeschlagen. Bitte erneut versuchen." });
    if (file?.fresh) void discardUpload(file.path);
    setFile({ path, name: f.name.slice(0, 200), type: f.type, size: f.size, fresh: true });
    setFileChanged(true);
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, 140));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = amount.trim() ? parseAmount(amount) : null;
    if (amount.trim() && (value === null || value <= 0)) return setErrors({ amount: "Bitte einen gültigen Betrag eingeben." });
    start(async () => {
      const res = await saveDocument({
        id: doc?.id,
        title,
        kind,
        memberId: memberId || null,
        issuer,
        documentDate: documentDate || null,
        dueDate: dueDate || null,
        dueNote,
        amount: value,
        paid,
        recurringId: recurringId || null,
        notes,
        shareWithCaregivers: share,
        file: fileChanged ? (file ? { path: file.path, name: file.name, type: file.type, size: file.size } : null) : undefined,
      });
      if (res.ok) {
        pendingUpload.current = null;
        toast(res.message ?? "Gespeichert");
        onDone();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast(res.error ?? "Bitte Eingaben prüfen", "error");
      }
    });
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Datei</span>
        {file ? (
          <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
            <Paperclip className="size-4 shrink-0 text-fg-muted" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{file.name}</span>
              {file.size > 0 && <span className="block text-[12px] text-fg-muted">{formatBytes(file.size)}</span>}
            </span>
            <button
              type="button"
              aria-label="Datei entfernen"
              className="inline-flex size-9 items-center justify-center rounded-full text-fg-muted hover:text-danger"
              onClick={() => {
                if (file.fresh) void discardUpload(file.path);
                setFile(null);
                setFileChanged(true);
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <label className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-strong text-[15px] font-medium hover:bg-surface-2">
            {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <FileUp className="size-5" aria-hidden />}
            {uploading ? "Wird hochgeladen …" : "PDF oder Foto auswählen"}
            <input type="file" accept="application/pdf,image/*" className="sr-only" disabled={uploading} onChange={(e) => upload(e.target.files?.[0])} aria-label="Datei auswählen" />
          </label>
        )}
        {canExtract && (
          <Button type="button" size="sm" variant="outline" onClick={extract} loading={extracting} className="justify-self-start">
            <Sparkles className="size-4" aria-hidden /> Mit KI auslesen
          </Button>
        )}
        {errors.file ? (
          <p className="text-[13px] text-danger" role="alert">
            {errors.file}
          </p>
        ) : (
          <p className="text-[13px] text-fg-subtle">Optional. Wird privat gespeichert und nur über kurzlebige Links geöffnet. Max. 20 MB.</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="doc-kind">
          <Select id="doc-kind" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_EMOJI[k]} {KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Gehört zu" htmlFor="doc-member">
          <Select id="doc-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Familie</option>
            {members
              .filter((m) => m.isActive && m.role !== "caregiver")
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Titel" htmlFor="doc-title" error={errors.title}>
        <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "vaccination" ? "z. B. Impfpass Mia" : kind === "invoice" ? "z. B. Rechnung Kinderwagen" : "z. B. Mietvertrag"} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === "invoice" ? "Rechnungssteller" : kind === "vaccination" ? "Praxis" : "Aussteller/Anbieter"} htmlFor="doc-issuer">
          <Input id="doc-issuer" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Datum" htmlFor="doc-date">
          <Input id="doc-date" type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} />
        </Field>
      </div>
      {kind === "invoice" && (
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label="Betrag" htmlFor="doc-amount" error={errors.amount}>
            <div className="relative">
              <Input id="doc-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" className="pr-8 tabular-nums" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden>
                €
              </span>
            </div>
          </Field>
          <label className="flex h-11 items-center gap-2 text-[15px]">
            <Switch checked={paid} onCheckedChange={setPaid} aria-label="Bezahlt" /> Bezahlt
          </label>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={DUE_LABELS[kind]} htmlFor="doc-due" error={errors.dueDate} hint="Erinnerung in der Übersicht">
          <Input id="doc-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Wofür?" htmlFor="doc-due-note" error={errors.dueNote}>
          <Input id="doc-due-note" value={dueNote} onChange={(e) => setDueNote(e.target.value)} placeholder={kind === "vaccination" ? "z. B. Auffrischung laut Arzt" : "optional"} />
        </Field>
      </div>
      {kind === "contract" && contracts.length > 0 && (
        <Field label="Gehört zu Fixkosten/Vertrag" htmlFor="doc-recurring" hint="Kündigungsfristen pflegst du unter Finanzen → Fixkosten.">
          <Select id="doc-recurring" value={recurringId} onChange={(e) => setRecurringId(e.target.value)}>
            <option value="">Keine Verknüpfung</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Notizen" htmlFor="doc-notes">
        <Textarea id="doc-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="z. B. Vertragsnummer, Ablageort des Originals" />
      </Field>
      {hasCaregivers && (
        <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <span>
            <span className="block text-[15px] font-medium">Für Betreuungspersonen freigeben</span>
            <span className="block text-[13px] text-fg-muted">z. B. Impfpass für Oma, wenn sie mit zum Arzt geht.</span>
          </span>
          <Switch checked={share} onCheckedChange={setShare} aria-label="Für Betreuungspersonen freigeben" />
        </label>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {doc ? (
          confirmDelete ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteDocument(doc.id);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    onDone();
                  }
                })
              }
            >
              Dokument und Datei löschen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending} disabled={uploading || extracting}>
          {doc ? "Speichern" : "Ablegen"}
        </Button>
      </div>
    </form>
  );
}
