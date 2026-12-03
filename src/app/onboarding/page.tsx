import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Onboarding } from "@/features/family/onboarding";
import { getCurrentUser } from "@/lib/family/context";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Willkommen" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { code, neu } = await searchParams;

  const supabase = await createClient();
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("family_members").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ]);

  // Bereits Mitglied? Dann nur auf ausdrücklichen Wunsch (weitere Familie) bleiben.
  if (count && !code && !neu) redirect("/");

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <Onboarding defaultName={profile?.display_name ?? ""} initialCode={typeof code === "string" ? code : undefined} />
      </div>
    </main>
  );
}
