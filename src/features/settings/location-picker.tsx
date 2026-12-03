"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { updateFamilyLocation } from "@/features/family/actions";
import type { GeocodeResult } from "@/lib/weather/open-meteo";

export function LocationPicker({ current, canEdit }: { current: string | null; canEdit: boolean }) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Ortssuche fehlgeschlagen");
        setResults(json.results);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  const save = (r: GeocodeResult | null) =>
    startSave(async () => {
      const res = await updateFamilyLocation(
        r ? { locationName: r.detail ? `${r.name}, ${r.detail.split(", ").slice(-2).join(", ")}` : r.name, latitude: r.latitude, longitude: r.longitude } : null,
      );
      if (res.error) toast(res.error, "error");
      else {
        toast(res.message ?? "Gespeichert");
        setQuery("");
        setResults([]);
      }
    });

  // Ergebnisse nur für eine ausreichend lange Suchanfrage anzeigen
  const shown = query.trim().length >= 2 ? results : [];

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 rounded-lg bg-surface-2/60 px-3 py-3">
        <MapPin className="size-5 shrink-0 text-fg-muted" aria-hidden />
        <span className="flex-1 text-[15px]">{current ?? <span className="text-fg-muted">Kein Wohnort hinterlegt</span>}</span>
        {current && canEdit && (
          <Button size="sm" variant="ghost" onClick={() => save(null)} disabled={saving} aria-label="Wohnort entfernen">
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>

      {canEdit && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ort oder Postleitzahl suchen"
            className="pl-10"
            aria-label="Ort suchen"
            autoComplete="off"
          />
          {searching && <Loader2 className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-fg-subtle" aria-hidden />}
        </div>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      {shown.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {shown.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={saving}
                onClick={() => save(r)}
                className="flex w-full flex-col items-start bg-surface px-4 py-3 text-left hover:bg-surface-2"
              >
                <span className="text-[15px] font-medium">{r.name}</span>
                <span className="text-[13px] text-fg-muted">{r.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12px] text-fg-subtle">Wetterdaten von Open-Meteo.com. Gespeichert werden nur Ortsname und Koordinaten.</p>
    </div>
  );
}
