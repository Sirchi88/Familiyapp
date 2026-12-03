import type { Metadata } from "next";
import { FamilyPage } from "@/features/family/family-page";
import type { InvitationView } from "@/features/family/invitations";
import { requireModuleAccess } from "@/lib/family/context";
import { hasAccess } from "@/lib/modules";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Familie" };

export default async function FamiliePage() {
  const ctx = await requireModuleAccess("family", "read");
  let invitations: InvitationView[] | null = null;

  if (hasAccess(ctx.permissions.family, "write")) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("family_invitations")
      .select("id, code, role, member_id, expires_at")
      .eq("family_id", ctx.family.id)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    invitations = (data ?? []).map((i) => ({
      id: i.id,
      code: i.code,
      role: i.role,
      memberName: ctx.members.find((m) => m.id === i.member_id)?.display_name ?? null,
      expiresAt: i.expires_at,
    }));
  }

  return <FamilyPage invitations={invitations} siteUrl={await getSiteUrl()} />;
}
