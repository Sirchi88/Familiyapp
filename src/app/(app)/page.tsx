import type { Metadata } from "next";
import { Dashboard } from "@/features/dashboard/dashboard";
import { mergeLayout } from "@/features/dashboard/layout";
import type { SetupStep } from "@/features/dashboard/tiles/setup-tile";
import { getFamilyContext } from "@/lib/family/context";
import { hasAccess } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Übersicht" };

export default async function DashboardPage() {
  const ctx = await getFamilyContext();
  const supabase = await createClient();

  const { data: stored } = await supabase
    .from("dashboard_layouts")
    .select("tiles")
    .eq("family_id", ctx.family.id)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  const active = ctx.members.filter((m) => m.is_active);
  const canManageFamily = hasAccess(ctx.permissions.family, "write");
  const canEditSettings = hasAccess(ctx.permissions.settings, "write");

  // Einrichtungsschritte aus echten Daten ableiten
  const steps: SetupStep[] = [];
  if (canEditSettings) {
    steps.push({ key: "location", label: "Wohnort für Wetter festlegen", done: ctx.family.latitude !== null, href: "/einstellungen#wohnort" });
  }
  if (canManageFamily) {
    steps.push({ key: "members", label: "Familienmitglieder hinzufügen", done: active.length > 1, href: "/familie" });
    steps.push({ key: "accounts", label: "Partner/in einladen", done: active.filter((m) => m.user_id).length > 1, href: "/familie#einladungen" });
  }
  steps.push({ key: "birthdays", label: "Geburtstage eintragen", done: active.some((m) => m.birthday), href: "/familie" });

  return <Dashboard initialLayout={mergeLayout(stored?.tiles)} setupSteps={steps} />;
}
