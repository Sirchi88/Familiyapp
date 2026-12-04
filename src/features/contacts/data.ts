import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FamilyContext } from "@/lib/family/context";
import type { ContactKind } from "./kinds";

export interface ContactView {
  id: string;
  name: string;
  kind: ContactKind;
  roleNote: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  notes: string | null;
  memberId: string | null;
  favorite: boolean;
  shareWithCaregivers: boolean;
}

export async function loadContacts(ctx: FamilyContext): Promise<ContactView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .select("id, name, kind, role_note, phone, mobile, email, address, website, notes, member_id, favorite, share_with_caregivers")
    .eq("family_id", ctx.family.id)
    .order("name")
    .limit(2000);
  if (error) throw error;
  return data.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as ContactKind,
    roleNote: c.role_note,
    phone: c.phone,
    mobile: c.mobile,
    email: c.email,
    address: c.address,
    website: c.website,
    notes: c.notes,
    memberId: c.member_id,
    favorite: c.favorite,
    shareWithCaregivers: c.share_with_caregivers,
  }));
}
