"use client";

import { useState, useTransition } from "react";
import { Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { setMemberOverride, setRolePermission } from "@/features/family/actions";
import {
  ACCESS_LABELS,
  ALL_MODULES,
  MODULE_LABELS,
  ROLE_LABELS,
  type AccessLevel,
  type AppModule,
  type FamilyRole,
} from "@/lib/modules";
import { cn } from "@/lib/utils";

type EditableRole = Exclude<FamilyRole, "admin">;
const ROLES: EditableRole[] = ["parent", "child", "caregiver"];

export type RoleMatrix = Record<EditableRole, Record<AppModule, AccessLevel>>;
export type OverrideMap = Record<string, Partial<Record<AppModule, AccessLevel>>>;

const accessTone: Record<AccessLevel, string> = {
  none: "text-fg-subtle",
  read: "text-accent-calendar",
  write: "text-success",
};

export function PermissionsEditor({ matrix, overrides }: { matrix: RoleMatrix; overrides: OverrideMap }) {
  const toast = useToast();
  const { members } = useFamily();
  const [roleState, setRoleState] = useState(matrix);
  const [overrideState, setOverrideState] = useState(overrides);
  const [, start] = useTransition();
  const [selectedMember, setSelectedMember] = useState<string>("");

  const changeRole = (role: EditableRole, module: AppModule, access: AccessLevel) => {
    const prev = roleState;
    setRoleState({ ...roleState, [role]: { ...roleState[role], [module]: access } });
    start(async () => {
      const res = await setRolePermission({ role, module, access });
      if (res.error) {
        setRoleState(prev);
        toast(res.error, "error");
      }
    });
  };

  const changeOverride = (memberId: string, module: AppModule, access: AccessLevel | "inherit") => {
    const prev = overrideState;
    const current = { ...(overrideState[memberId] ?? {}) };
    if (access === "inherit") delete current[module];
    else current[module] = access;
    setOverrideState({ ...overrideState, [memberId]: current });
    start(async () => {
      const res = await setMemberOverride({ memberId, module, access });
      if (res.error) {
        setOverrideState(prev);
        toast(res.error, "error");
      }
    });
  };

  const nonAdmins = members.filter((m) => m.role !== "admin");
  const member = nonAdmins.find((m) => m.id === selectedMember);

  return (
    <div className="grid gap-8">
      {/* Rollenmatrix */}
      <div>
        <p className="mb-3 text-sm text-fg-muted">
          Legt fest, was jede Rolle standardmäßig sehen und bearbeiten darf. Administratoren haben immer vollen Zugriff.
        </p>
        <div className="-mx-4 overflow-x-auto px-4 [contain:inline-size] sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface py-2 pr-3 text-left font-medium text-fg-muted">Bereich</th>
                {ROLES.map((r) => (
                  <th key={r} className="px-1.5 py-2 text-left font-medium text-fg-muted">
                    {ROLE_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ALL_MODULES.map((m) => (
                <tr key={m} className="border-t border-border">
                  <td className="sticky left-0 border-t border-border bg-surface py-2 pr-3 font-medium">{MODULE_LABELS[m]}</td>
                  {ROLES.map((r) => (
                    <td key={r} className="border-t border-border px-1.5 py-1.5">
                      <Select
                        value={roleState[r][m]}
                        onChange={(e) => changeRole(r, m, e.target.value as AccessLevel)}
                        aria-label={`${ROLE_LABELS[r]}: ${MODULE_LABELS[m]}`}
                        className={cn("h-9 text-sm", accessTone[roleState[r][m]])}
                      >
                        {(["none", "read", "write"] as AccessLevel[]).map((a) => (
                          <option key={a} value={a}>
                            {ACCESS_LABELS[a]}
                          </option>
                        ))}
                      </Select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individuelle Freigaben */}
      <div>
        <h3 className="text-[15px] font-semibold">Individuelle Freigaben</h3>
        <p className="mb-3 mt-1 text-sm text-fg-muted">
          Ausnahmen für einzelne Personen – z. B. damit die Oma als Betreuungsperson den Essensplan sehen darf.
        </p>
        {nonAdmins.length === 0 ? (
          <p className="text-sm text-fg-subtle">Es gibt keine Mitglieder ohne Administratorrolle.</p>
        ) : (
          <>
            <Select value={selectedMember} onChange={(e) => setSelectedMember(e.target.value)} aria-label="Mitglied wählen">
              <option value="">Mitglied wählen …</option>
              {nonAdmins.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} ({ROLE_LABELS[m.role]})
                </option>
              ))}
            </Select>
            {member && (
              <div className="mt-4 overflow-hidden rounded-lg border border-border">
                <div className="flex items-center gap-3 border-b border-border bg-surface-2/50 px-4 py-3">
                  <Avatar name={member.displayName} color={member.color} size="sm" />
                  <span className="font-medium">{member.displayName}</span>
                </div>
                <ul className="divide-y divide-border">
                  {ALL_MODULES.map((m) => {
                    const role = member.role as EditableRole;
                    const override = overrideState[member.id]?.[m];
                    return (
                      <li key={m} className="flex items-center justify-between gap-3 px-4 py-2">
                        <span className="text-sm">{MODULE_LABELS[m]}</span>
                        <Select
                          value={override ?? "inherit"}
                          onChange={(e) => changeOverride(member.id, m, e.target.value as AccessLevel | "inherit")}
                          className={cn("h-9 w-44 text-sm", override && accessTone[override])}
                          aria-label={`${member.displayName}: ${MODULE_LABELS[m]}`}
                        >
                          <option value="inherit">Wie Rolle ({ACCESS_LABELS[roleState[role][m]]})</option>
                          {(["none", "read", "write"] as AccessLevel[]).map((a) => (
                            <option key={a} value={a}>
                              {ACCESS_LABELS[a]}
                            </option>
                          ))}
                        </Select>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
