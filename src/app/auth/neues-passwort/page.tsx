import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { NewPasswordForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Neues Passwort" };

export default function NewPasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <NewPasswordForm />
      </div>
    </main>
  );
}
