import type { ClientFamilyContext, ClientFamilyMember } from "@/components/layout/family-provider";
import type { FamilyContext, FamilyMember } from "./context";

export function toClientMember(m: FamilyMember): ClientFamilyMember {
  return {
    id: m.id,
    displayName: m.display_name,
    color: m.color,
    role: m.role,
    birthday: m.birthday,
    hasAccount: m.user_id !== null,
    isActive: m.is_active,
  };
}

/** Reduziert den Serverkontext auf das, was Client Components benötigen. */
export function toClientContext(ctx: FamilyContext): ClientFamilyContext {
  return {
    family: {
      id: ctx.family.id,
      name: ctx.family.name,
      timezone: ctx.family.timezone,
      stateCode: ctx.family.state_code,
      locationName: ctx.family.location_name,
      latitude: ctx.family.latitude,
      longitude: ctx.family.longitude,
    },
    me: toClientMember(ctx.member),
    members: ctx.members.filter((m) => m.is_active).map(toClientMember),
    permissions: ctx.permissions,
    email: ctx.email,
  };
}
