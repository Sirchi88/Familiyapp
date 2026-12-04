"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookUser, Mail, MapPin, Pencil, Phone, Plus, Search, Smartphone, Star, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { FilterChips } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { hasAccess } from "@/lib/modules";
import { mapsSearchUrl } from "@/features/outings/places";
import { deleteContact, saveContact } from "./actions";
import type { ContactView } from "./data";
import { CONTACT_EMOJI, CONTACT_KINDS, CONTACT_LABELS, EMERGENCY_NUMBERS, telHref, type ContactKind } from "./kinds";

export function ContactsPage({ contacts }: { contacts: ContactView[] }) {
  const router = useRouter();
  const { permissions, members } = useFamily();
  const canWrite = hasAccess(permissions.family, "write");
  const [sheet, setSheet] = useState<{ contact?: ContactView } | null>(null);
  const [filter, setFilter] = useState<"all" | "favorites" | ContactKind>("all");
  const [query, setQuery] = useState("");
  const memberName = new Map(members.map((m) => [m.id, m.displayName]));
  const q = query.trim().toLowerCase();
  const list = contacts
    .filter(
      (c) =>
        (filter === "all" || (filter === "favorites" ? c.favorite : c.kind === filter)) &&
        (!q || [c.name, c.roleNote ?? "", c.notes ?? "", c.phone ?? "", c.mobile ?? "", CONTACT_LABELS[c.kind]].some((s) => s.toLowerCase().includes(q))),
    )
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, "de"));
  const usedKinds = CONTACT_KINDS.filter((k) => contacts.some((c) => c.kind === k));

  return (
    <div>
      <PageHeader
        title="Kontakte"
        description="Wichtige Nummern der Familie"
        actions={
          canWrite && (
            <Button size="sm" onClick={() => setSheet({})}>
              <Plus className="size-4" aria-hidden /> Kontakt
            </Button>
          )
        }
      />

      <Card className="mb-4 border-danger/30 p-4">
        <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-danger">Notrufnummern</h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          {EMERGENCY_NUMBERS.map((n) => (
            <li key={n.number}>
              <a href={telHref(n.number)} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                <span className="text-[14px]">{n.label}</span>
                <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold tabular-nums">
                  <Phone className="size-4" aria-hidden /> {n.number}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Card>

      {contacts.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookUser}
            title="Noch keine Kontakte"
            description="Kinderarzt, Kita, Babysitter, Großeltern … alle wichtigen Nummern an einem Ort – mit einem Tipp anrufen."
            action={canWrite && <Button size="sm" onClick={() => setSheet({})}>Ersten Kontakt anlegen</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input aria-label="Kontakte durchsuchen" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" />
          </div>
          <FilterChips
            label="Kontakte filtern"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all" as const, label: "Alle" },
              ...(contacts.some((c) => c.favorite) ? [{ value: "favorites" as const, label: "★ Wichtig" }] : []),
              ...usedKinds.map((k) => ({ value: k, label: CONTACT_LABELS[k] })),
            ]}
          />
          {list.length === 0 && <p className="py-6 text-center text-sm text-fg-muted">Keine passenden Kontakte.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((c) => (
              <Card key={c.id} className="grid gap-2 p-4">
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-lg" aria-hidden>
                    {CONTACT_EMOJI[c.kind]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-1.5 text-[16px] font-semibold">
                      <span className="truncate">{c.name}</span>
                      {c.favorite && <Star className="size-4 shrink-0 fill-warning text-warning" aria-label="wichtig" />}
                      {c.shareWithCaregivers && <Users className="size-3.5 shrink-0 text-fg-subtle" aria-label="für Betreuung freigegeben" />}
                    </h3>
                    <p className="truncate text-[13px] text-fg-muted">
                      {[c.roleNote ?? CONTACT_LABELS[c.kind], c.memberId ? memberName.get(c.memberId) : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {canWrite && (
                    <Button size="sm" variant="ghost" onClick={() => setSheet({ contact: c })} aria-label={`${c.name} bearbeiten`}>
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.phone && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={telHref(c.phone)} aria-label={`${c.name} anrufen: ${c.phone}`}>
                        <Phone className="size-4" aria-hidden /> {c.phone}
                      </a>
                    </Button>
                  )}
                  {c.mobile && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={telHref(c.mobile)} aria-label={`${c.name} mobil anrufen: ${c.mobile}`}>
                        <Smartphone className="size-4" aria-hidden /> {c.mobile}
                      </a>
                    </Button>
                  )}
                  {c.email && (
                    <Button size="sm" variant="ghost" asChild>
                      <a href={`mailto:${c.email}`} aria-label={`E-Mail an ${c.name}`}>
                        <Mail className="size-4" aria-hidden />
                      </a>
                    </Button>
                  )}
                  {c.address && (
                    <Button size="sm" variant="ghost" asChild>
                      <a href={mapsSearchUrl(c.name, c.address)} target="_blank" rel="noopener noreferrer" aria-label={`Adresse von ${c.name} in Google Maps`}>
                        <MapPin className="size-4" aria-hidden />
                      </a>
                    </Button>
                  )}
                </div>
                {c.notes && <p className="line-clamp-2 text-[13px] text-fg-muted">{c.notes}</p>}
              </Card>
            ))}
          </div>
        </div>
      )}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet && (
          <SheetContent title={sheet.contact ? "Kontakt bearbeiten" : "Neuer Kontakt"}>
            <ContactForm
              contact={sheet.contact}
              onDone={() => {
                setSheet(null);
                router.refresh();
              }}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function ContactForm({ contact, onDone }: { contact?: ContactView; onDone: () => void }) {
  const toast = useToast();
  const { members } = useFamily();
  const [v, setV] = useState({
    name: contact?.name ?? "",
    kind: contact?.kind ?? ("doctor" as ContactKind),
    roleNote: contact?.roleNote ?? "",
    phone: contact?.phone ?? "",
    mobile: contact?.mobile ?? "",
    email: contact?.email ?? "",
    address: contact?.address ?? "",
    website: contact?.website ?? "",
    notes: contact?.notes ?? "",
    memberId: contact?.memberId ?? "",
    favorite: contact?.favorite ?? false,
    shareWithCaregivers: contact?.shareWithCaregivers ?? false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((p) => ({ ...p, [k]: value }));
  const hasCaregivers = members.some((m) => m.role === "caregiver" && m.isActive);

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveContact({ id: contact?.id, ...v, memberId: v.memberId || null });
          if (res.ok) {
            toast(res.message ?? "Gespeichert");
            onDone();
          } else {
            setErrors(res.fieldErrors ?? {});
            toast(res.error ?? "Bitte Eingaben prüfen", "error");
          }
        });
      }}
    >
      <Field label="Name" htmlFor="contact-name" error={errors.name}>
        <Input id="contact-name" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="z. B. Dr. Huber, Kita Sonnenschein" autoFocus={!contact} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="contact-kind">
          <Select id="contact-kind" value={v.kind} onChange={(e) => set("kind", e.target.value as ContactKind)}>
            {CONTACT_KINDS.map((k) => (
              <option key={k} value={k}>
                {CONTACT_EMOJI[k]} {CONTACT_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Für wen?" htmlFor="contact-member">
          <Select id="contact-member" value={v.memberId} onChange={(e) => set("memberId", e.target.value)}>
            <option value="">Familie</option>
            {members
              .filter((m) => m.isActive && m.role !== "caregiver")
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Funktion" htmlFor="contact-role" error={errors.roleNote}>
        <Input id="contact-role" value={v.roleNote} onChange={(e) => set("roleNote", e.target.value)} placeholder="z. B. Kinderarzt, Gruppe Sonnenschein, Nachbarin" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Telefon" htmlFor="contact-phone" error={errors.phone}>
          <Input id="contact-phone" type="tel" inputMode="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Handy" htmlFor="contact-mobile" error={errors.mobile}>
          <Input id="contact-mobile" type="tel" inputMode="tel" value={v.mobile} onChange={(e) => set("mobile", e.target.value)} />
        </Field>
      </div>
      <Field label="E-Mail" htmlFor="contact-email" error={errors.email}>
        <Input id="contact-email" type="email" inputMode="email" value={v.email} onChange={(e) => set("email", e.target.value)} />
      </Field>
      <Field label="Adresse" htmlFor="contact-address" error={errors.address}>
        <Input id="contact-address" value={v.address} onChange={(e) => set("address", e.target.value)} />
      </Field>
      <Field label="Webseite" htmlFor="contact-website" error={errors.website}>
        <Input id="contact-website" type="url" value={v.website} onChange={(e) => set("website", e.target.value)} placeholder="https://…" />
      </Field>
      <Field label="Notizen" htmlFor="contact-notes">
        <Textarea id="contact-notes" rows={2} value={v.notes} onChange={(e) => set("notes", e.target.value)} placeholder="z. B. Sprechzeiten, Akutsprechstunde" />
      </Field>
      <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
        <span className="flex items-center gap-2 text-[15px] font-medium">
          <Star className="size-4 text-warning" aria-hidden /> Wichtig (oben anzeigen)
        </span>
        <Switch checked={v.favorite} onCheckedChange={(c) => set("favorite", c)} aria-label="Wichtig" />
      </label>
      {hasCaregivers && (
        <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <span>
            <span className="block text-[15px] font-medium">Für Betreuungspersonen sichtbar</span>
            <span className="block text-[13px] text-fg-muted">z. B. Kinderarzt und Kita für Oma und Babysitter.</span>
          </span>
          <Switch checked={v.shareWithCaregivers} onCheckedChange={(c) => set("shareWithCaregivers", c)} aria-label="Für Betreuungspersonen sichtbar" />
        </label>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {contact ? (
          confirm ? (
            <Button
              type="button"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteContact(contact.id);
                  if (res.error) toast(res.error, "error");
                  else {
                    toast(res.message ?? "Gelöscht");
                    onDone();
                  }
                })
              }
            >
              Wirklich löschen?
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="size-4" aria-hidden /> Löschen
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {contact ? "Speichern" : "Kontakt speichern"}
        </Button>
      </div>
    </form>
  );
}
