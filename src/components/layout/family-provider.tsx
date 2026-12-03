"use client";

import { createContext, useContext } from "react";
import type { FamilyRole, PermissionMap } from "@/lib/modules";

export interface ClientFamilyMember {
  id: string;
  displayName: string;
  color: string;
  role: FamilyRole;
  birthday: string | null;
  hasAccount: boolean;
  isActive: boolean;
}

export interface ClientFamilyContext {
  family: {
    id: string;
    name: string;
    timezone: string;
    stateCode: string;
    locationName: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  me: ClientFamilyMember;
  members: ClientFamilyMember[];
  permissions: PermissionMap;
  email: string | null;
}

const Ctx = createContext<ClientFamilyContext | null>(null);

export function FamilyProvider({ value, children }: { value: ClientFamilyContext; children: React.ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export function useFamily() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useFamily muss innerhalb von FamilyProvider verwendet werden");
  return ctx;
}
