"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { ClientFamilyMember } from "@/components/layout/family-provider";
import { initialActionState } from "@/lib/actions/types";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type FamilyRole } from "@/lib/modules";
import { removeMember, saveMember } from "./actions";
import { ColorPicker } from "./color-picker";
import { MEMBER_COLORS } from "./constants";

export function MemberForm({
  member,
  canManage,
  isAdmin,
  isSelf,
  onDone,
}: {
  member?: ClientFamilyMember;
  canManage: boolean;
  isAdmin: boolean;
  isSelf: boolean;
  onDone: () => void;
}) {
  const toast = useToast();
  const [state, action, pending] = useActionState(saveMember, initialActionState);
  const [color, setColor] = useState(member?.color ?? MEMBER_COLORS[2]);
  const [role, setRole] = useState<FamilyRole>(member?.role ?? "child");
  const [removing, startRemove] = useTransition();
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (state.ok) {
      toast(state.message ?? "Gespeichert");
      onDone();
    } else if (state.error) {
      toast(state.error, "error");
    }
  }, [state, toast, onDone]);

  // Rollen dürfen nur Administratoren ändern; "admin" nur Admins vergeben
  const roleEditable = isAdmin && !(isSelf && member?.role === "admin");
  const roleOptions: FamilyRole[] = isAdmin ? ["admin", "parent", "child", "caregiver"] : ["parent", "child", "caregiver"];

  return (
    <form action={action} className="grid gap-4" noValidate>
      {member && <input type="hidden" name="memberId" value={member.id} />}
      <Field label="Name" htmlFor="displayName" error={state.fieldErrors?.displayName}>
        <Input id="displayName" name="displayName" defaultValue={member?.displayName} placeholder="z. B. Mia" required autoFocus={!member} />
      </Field>

      <Field label="Rolle" htmlFor="role" hint={ROLE_DESCRIPTIONS[role]}>
        {member && !roleEditable ? (
          <>
            <input type="hidden" name="role" value={member.role} />
            <Input id="role" value={ROLE_LABELS[member.role]} disabled readOnly />
          </>
        ) : (
          <Select id="role" name="role" value={role} onChange={(e) => setRole(e.target.value as FamilyRole)} disabled={!canManage && !member}>
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Field label="Geburtstag" htmlFor="birthday" error={state.fieldErrors?.birthday}>
        <Input id="birthday" name="birthday" type="date" defaultValue={member?.birthday ?? ""} max={new Date().toISOString().slice(0, 10)} />
      </Field>

      <Field label="Farbe" htmlFor="color">
        <ColorPicker name="color" value={color} onChange={setColor} />
      </Field>

      {state.error && (
        <p className="rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
          {state.error}
        </p>
      )}

      <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {member && canManage && !isSelf ? (
          confirmRemove ? (
            <Button
              type="button"
              variant="danger"
              loading={removing}
              onClick={() =>
                startRemove(async () => {
                  const res = await removeMember(member.id);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Entfernt");
                    onDone();
                  }
                })
              }
            >
              Wirklich entfernen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirmRemove(true)}>
              <Trash2 className="size-4" aria-hidden /> Entfernen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {member ? "Speichern" : "Hinzufügen"}
        </Button>
      </div>
    </form>
  );
}
