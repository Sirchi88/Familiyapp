import type { Metadata } from "next";
import { loadContractOptions, loadDocuments } from "@/features/documents/data";
import { DocumentsPage } from "@/features/documents/documents-page";
import { loadCategories } from "@/features/finance/data";
import { getFamilyContext } from "@/lib/family/context";
import { hasAccess } from "@/lib/modules";
import { formatPlainDate, todayIn } from "@/lib/dates";
import { redirect } from "next/navigation";
import { isAiConfigured } from "@/features/assistant/config";

export const metadata: Metadata = { title: "Dokumente" };

export default async function DokumentePage() {
  const ctx = await getFamilyContext();
  // Betreuungspersonen dürfen ausdrücklich freigegebene Dokumente sehen (RLS filtert)
  const isCaregiver = ctx.member.role === "caregiver";
  if (!hasAccess(ctx.permissions.documents, "read") && !isCaregiver) redirect("/?kein-zugriff=documents");
  const [documents, contracts, categories] = await Promise.all([
    loadDocuments(ctx),
    loadContractOptions(ctx),
    hasAccess(ctx.permissions.finance, "write") ? loadCategories(ctx) : Promise.resolve([]),
  ]);
  return (
    <DocumentsPage
      documents={documents}
      today={formatPlainDate(todayIn(ctx.family.timezone))}
      contracts={contracts}
      aiEnabled={isAiConfigured() && hasAccess(ctx.permissions.ai, "read") && hasAccess(ctx.permissions.documents, "write")}
      expenseCategories={categories.filter((c) => c.kind === "expense").map(({ id, name, key }) => ({ id, name, key }))}
    />
  );
}
