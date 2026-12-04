"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFamilyContext, type FamilyContext } from "@/lib/family/context";
import { friendlyError, zodFieldErrors, type ActionState } from "@/lib/actions/types";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { formatEuro } from "@/lib/money";
import { ALLOWED_FILE_TYPES, isValidStoragePath } from "./kinds";
import { documentSchema, type DocumentInput } from "./schemas";

const DENIED = { error: "Dafür fehlt dir die Berechtigung." };
const BUCKET = "documents";

function revalidateDocuments() {
  revalidatePath("/dokumente");
  revalidatePath("/");
}

async function requireDocumentsWrite(): Promise<FamilyContext | null> {
  const ctx = await getFamilyContext();
  return hasAccess(ctx.permissions.documents, "write") ? ctx : null;
}

/** Prüft, dass die hochgeladene Datei wirklich im Ordner der Familie liegt. */
async function fileExists(path: string) {
  const supabase = await createClient();
  const [family, folder, name] = path.split("/");
  const { data, error } = await supabase.storage.from(BUCKET).list(`${family}/${folder}`, { limit: 10, search: name });
  return !error && (data ?? []).some((o) => o.name === name);
}

async function removeFile(path: string | null) {
  if (!path) return;
  const supabase = await createClient();
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error("[documents] Datei konnte nicht gelöscht werden", error.message);
}

export async function saveDocument(input: DocumentInput): Promise<ActionState & { documentId?: string }> {
  const ctx = await requireDocumentsWrite();
  if (!ctx) return DENIED;
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  if (v.memberId && !ctx.members.some((m) => m.id === v.memberId)) return { error: "Unbekanntes Familienmitglied." };
  if (v.file) {
    if (!isValidStoragePath(v.file.path, ctx.family.id)) return { error: "Ungültiger Dateipfad." };
    if (!(ALLOWED_FILE_TYPES as readonly string[]).includes(v.file.type)) return { error: "Dateityp nicht erlaubt." };
    if (!(await fileExists(v.file.path))) return { error: "Die Datei wurde nicht gefunden. Bitte erneut hochladen." };
  }
  const supabase = await createClient();
  if (v.recurringId) {
    const { data } = await supabase.from("recurring_payments").select("id").eq("id", v.recurringId).eq("family_id", ctx.family.id).maybeSingle();
    if (!data) return { error: "Unbekannter Vertrag." };
  }

  let oldPath: string | null = null;
  if (v.id) {
    const { data } = await supabase.from("documents").select("file_path").eq("id", v.id).eq("family_id", ctx.family.id).maybeSingle();
    if (!data) return { error: "Dokument nicht gefunden." };
    oldPath = data.file_path;
  }

  const row = {
    title: v.title,
    kind: v.kind,
    member_id: v.memberId,
    issuer: v.issuer,
    document_date: v.documentDate,
    due_date: v.dueDate,
    due_note: v.dueNote,
    amount: v.amount,
    paid: v.kind === "invoice" ? v.paid : false,
    recurring_id: v.recurringId,
    notes: v.notes,
    share_with_caregivers: v.shareWithCaregivers,
    ...(v.file !== undefined
      ? { file_path: v.file?.path ?? null, file_name: v.file?.name ?? null, file_type: v.file?.type ?? null, file_size: v.file?.size ?? null }
      : {}),
  };
  const res = v.id
    ? await supabase.from("documents").update(row).eq("id", v.id).eq("family_id", ctx.family.id).select("id").single()
    : await supabase.from("documents").insert({ ...row, family_id: ctx.family.id, created_by: ctx.userId }).select("id").single();
  if (res.error) {
    // Hochgeladene, aber nicht gespeicherte Datei wieder entfernen
    if (v.file && v.file.path !== oldPath) await removeFile(v.file.path);
    return { error: friendlyError(res.error.message) };
  }
  if (v.file !== undefined && oldPath && oldPath !== v.file?.path) await removeFile(oldPath);
  revalidateDocuments();
  return { ok: true, documentId: res.data.id, message: v.id ? "Dokument gespeichert" : `„${v.title}“ abgelegt` };
}

/** Verwirft eine hochgeladene Datei, wenn das Formular abgebrochen wird. */
export async function discardUpload(path: string): Promise<ActionState> {
  const ctx = await requireDocumentsWrite();
  if (!ctx) return DENIED;
  if (!isValidStoragePath(path, ctx.family.id)) return { error: "Ungültiger Dateipfad." };
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select("id").eq("file_path", path).maybeSingle();
  if (!data) await removeFile(path);
  return { ok: true };
}

export async function deleteDocument(id: string): Promise<ActionState> {
  const ctx = await requireDocumentsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").delete().eq("id", id).eq("family_id", ctx.family.id).select("file_path").maybeSingle();
  if (error) return { error: friendlyError(error.message) };
  if (!data) return { error: "Dokument nicht gefunden." };
  await removeFile(data.file_path);
  revalidateDocuments();
  return { ok: true, message: "Dokument gelöscht" };
}

export async function setPaid(id: string, paid: boolean): Promise<ActionState> {
  const ctx = await requireDocumentsWrite();
  if (!ctx) return DENIED;
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({ paid }).eq("id", id).eq("family_id", ctx.family.id).eq("kind", "invoice");
  if (error) return { error: friendlyError(error.message) };
  revalidateDocuments();
  return { ok: true, message: paid ? "Als bezahlt markiert" : "Wieder offen" };
}

/** Rechnung als Ausgabe ins Haushaltsbuch übernehmen (nur einmal) und als bezahlt markieren. */
export async function bookInvoice(id: string, categoryId: string | null): Promise<ActionState> {
  const ctx = await requireDocumentsWrite();
  if (!ctx) return DENIED;
  if (!hasAccess(ctx.permissions.finance, "write")) return { error: "Dir fehlt die Berechtigung für Finanzen." };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("title, issuer, amount, transaction_id, kind").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!doc || doc.kind !== "invoice") return { error: "Rechnung nicht gefunden." };
  if (doc.transaction_id) return { error: "Diese Rechnung ist bereits gebucht." };
  if (!doc.amount) return { error: "Bitte zuerst den Betrag der Rechnung eintragen." };
  if (categoryId) {
    const { data } = await supabase.from("finance_categories").select("id").eq("id", categoryId).eq("family_id", ctx.family.id).eq("kind", "expense").maybeSingle();
    if (!data) return { error: "Unbekannte Kategorie." };
  }
  const { data: tx, error } = await supabase
    .from("transactions")
    .insert({
      family_id: ctx.family.id,
      date: formatPlainDate(todayIn(ctx.family.timezone)),
      kind: "expense",
      amount: Number(doc.amount),
      category_id: categoryId,
      description: `Rechnung: ${doc.title}`.slice(0, 200),
      counterparty: doc.issuer,
      source: "manual",
      member_id: ctx.member.id,
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error.message) };
  const upd = await supabase.from("documents").update({ transaction_id: tx.id, paid: true }).eq("id", id).eq("family_id", ctx.family.id);
  if (upd.error) return { error: friendlyError(upd.error.message) };
  revalidateDocuments();
  revalidatePath("/finanzen");
  return { ok: true, message: `${formatEuro(Number(doc.amount))} gebucht und als bezahlt markiert` };
}

/**
 * Kurzlebiger, signierter Link (60 s) zum Öffnen der Datei. Die Storage-RLS
 * prüft dabei erneut, ob der Nutzer das Dokument sehen darf.
 */
export async function getDocumentUrl(id: string, download = false): Promise<{ url?: string; error?: string }> {
  const ctx = await getFamilyContext();
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("file_path, file_name").eq("id", id).eq("family_id", ctx.family.id).maybeSingle();
  if (!doc?.file_path) return { error: "Keine Datei vorhanden." };
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.file_path, 60, download ? { download: doc.file_name ?? true } : undefined);
  if (error || !data) return { error: "Die Datei kann gerade nicht geöffnet werden." };
  return { url: data.signedUrl };
}
