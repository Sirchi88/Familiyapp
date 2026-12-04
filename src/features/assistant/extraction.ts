import { z } from "zod";
import { DOCUMENT_KINDS, type DocumentKind } from "@/features/documents/kinds";
import { resolveNames } from "./proposals";

/** Formate, die die KI lesen kann (HEIC nicht) */
export const EXTRACT_MEDIA_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

export const extractionSchema = z.object({
  title: z.string(),
  kind: z.enum(DOCUMENT_KINDS),
  issuer: z.string().nullable(),
  document_date: z.string().nullable(),
  due_date: z.string().nullable(),
  due_note: z.string().nullable(),
  amount: z.number().nullable(),
  member_name: z.string().nullable(),
});
export type Extraction = z.infer<typeof extractionSchema>;

export interface DocumentSuggestion {
  title: string;
  kind: DocumentKind;
  issuer: string | null;
  documentDate: string | null;
  dueDate: string | null;
  dueNote: string | null;
  amount: number | null;
  memberId: string | null;
}

const isDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null);
const clip = (v: string | null, max: number) => (v?.trim() ? v.trim().slice(0, max) : null);

/** Bereinigt die KI-Antwort, bevor sie ins Formular übernommen wird */
export function normalizeExtraction(e: Extraction, members: { id: string; name: string }[]): DocumentSuggestion {
  const amount = e.amount !== null && Number.isFinite(e.amount) && e.amount > 0 && e.amount < 10_000_000 ? Math.round(e.amount * 100) / 100 : null;
  return {
    title: clip(e.title, 140) ?? "Dokument",
    kind: e.kind,
    issuer: clip(e.issuer, 120),
    documentDate: isDate(e.document_date),
    dueDate: isDate(e.due_date),
    dueNote: clip(e.due_note, 140),
    amount,
    memberId: e.member_name ? (resolveNames([e.member_name], members).ids[0] ?? null) : null,
  };
}
