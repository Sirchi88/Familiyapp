"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { deleteStore, saveStore } from "./actions";
import type { StoreView } from "./data";
import { COMMON_STORES } from "./schemas";

export function StoreManager({ stores, onChanged }: { stores: StoreView[]; onChanged: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const existing = new Set(stores.map((s) => s.name.toLowerCase()));
  const run = (fn: () => Promise<{ ok?: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast(res.error, "error");
      else {
        if (res.message) toast(res.message);
        onChanged();
      }
    });

  return (
    <div className="grid gap-5">
      <section>
        <h3 className="mb-2 text-sm font-medium">Eure Märkte</h3>
        {stores.length === 0 ? (
          <p className="text-sm text-fg-muted">Noch keine Märkte. Artikel ohne Markt gelten für jeden Einkauf.</p>
        ) : (
          <ul className="grid gap-1.5">
            {stores.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2">
                <span className="size-3 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="flex-1 text-[15px]">{s.name}</span>
                <button type="button" aria-label={`${s.name} entfernen`} className="rounded-md p-1.5 text-fg-muted hover:text-danger" onClick={() => run(() => deleteStore(s.id))}>
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Schnell hinzufügen</h3>
        <div className="flex flex-wrap gap-2">
          {COMMON_STORES.filter((s) => !existing.has(s.name.toLowerCase())).map((s) => (
            <button
              key={s.name}
              type="button"
              disabled={pending}
              onClick={() => run(() => saveStore(s))}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border px-3 text-sm font-medium hover:bg-surface-2"
            >
              <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
            </button>
          ))}
        </div>
      </section>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) run(async () => {
            const res = await saveStore({ name, color: "#64748b" });
            if (res.ok) setName("");
            return res;
          });
        }}
      >
        <Input aria-label="Eigener Markt" value={name} onChange={(e) => setName(e.target.value)} placeholder="Anderer Markt, z. B. Hofladen" />
        <Button type="submit" variant="secondary" loading={pending} aria-label="Markt hinzufügen">
          <Plus className="size-4" aria-hidden />
        </Button>
      </form>
    </div>
  );
}
