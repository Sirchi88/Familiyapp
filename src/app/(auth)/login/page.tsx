import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, fehler } = await searchParams;
  return (
    <>
      {fehler && (
        <p className="mb-4 rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
          Der Link ist ungültig oder abgelaufen. Bitte versuche es erneut.
        </p>
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
