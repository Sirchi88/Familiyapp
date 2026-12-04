import type { Metadata } from "next";
import { ContactsPage } from "@/features/contacts/contacts-page";
import { loadContacts } from "@/features/contacts/data";
import { requireModuleAccess } from "@/lib/family/context";

export const metadata: Metadata = { title: "Kontakte" };

export default async function KontaktePage() {
  const ctx = await requireModuleAccess("family", "read");
  return <ContactsPage contacts={await loadContacts(ctx)} />;
}
