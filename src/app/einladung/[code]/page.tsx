import { redirect } from "next/navigation";

/** Einladungslink: leitet (nach Anmeldung, via Proxy) ins Onboarding mit vorausgefülltem Code. */
export default async function InvitationPage({ params }: PageProps<"/einladung/[code]">) {
  const { code } = await params;
  redirect(`/onboarding?code=${encodeURIComponent(code.toUpperCase())}`);
}
