import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import type { DocumentKind } from "./kinds";

export interface DocumentView {
  id: string;
  title: string;
  kind: DocumentKind;
  memberId: string | null;
  issuer: string | null;
  documentDate: string | null;
  dueDate: string | null;
  dueNote: string | null;
  amount: number | null;
  paid: boolean;
  recurringId: string | null;
  transactionId: string | null;
  notes: string | null;
  shareWithCaregivers: boolean;
  file: { path: string; name: string; type: string | null; size: number | null } | null;
  createdAt: string;
}

export async function loadDocuments(ctx: FamilyContext): Promise<DocumentView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, title, kind, member_id, issuer, document_date, due_date, due_note, amount, paid, recurring_id, transaction_id, notes, share_with_caregivers, file_path, file_name, file_type, file_size, created_at")
    .eq("family_id", ctx.family.id)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return data.map((d) => ({
    id: d.id,
    title: d.title,
    kind: d.kind as DocumentKind,
    memberId: d.member_id,
    issuer: d.issuer,
    documentDate: d.document_date,
    dueDate: d.due_date,
    dueNote: d.due_note,
    amount: d.amount === null ? null : Number(d.amount),
    paid: d.paid,
    recurringId: d.recurring_id,
    transactionId: d.transaction_id,
    notes: d.notes,
    shareWithCaregivers: d.share_with_caregivers,
    file: d.file_path && d.file_name ? { path: d.file_path, name: d.file_name, type: d.file_type, size: d.file_size } : null,
    createdAt: d.created_at,
  }));
}

/** Fixkosten/Verträge zum Verknüpfen – nur wenn Finanzen lesbar sind. */
export async function loadContractOptions(ctx: FamilyContext): Promise<{ id: string; name: string }[]> {
  if (ctx.permissions.finance === "none") return [];
  const supabase = await createClient();
  const { data } = await supabase.from("recurring_payments").select("id, name").eq("family_id", ctx.family.id).order("name");
  return data ?? [];
}
