"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CloudSun, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { weekdayShort } from "@/lib/dates";
import type { WeatherForecast } from "@/lib/weather/open-meteo";
import { TileShell } from "./tile-shell";
import { WeatherIcon } from "./weather-icon";

export type WeatherResponse =
  | { status: "ok"; location: string | null; forecast: WeatherForecast }
  | { status: "no-location" }
  | { status: "error"; message: string };

export function useWeather(locationKey: string) {
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/weather", { cache: "no-store" })
      .then((r) => r.json() as Promise<WeatherResponse>)
      .catch((): WeatherResponse => ({ status: "error", message: "Keine Verbindung." }))
      .then((json) => {
        if (!cancelled) setData(json);
      });
    return () => {
      cancelled = true;
    };
  }, [locationKey, attempt]);

  const retry = () => {
    setData(null);
    setAttempt((a) => a + 1);
  };
  return { data, retry };
}

export function WeatherTile({
  data,
  retry,
  canEditSettings,
}: {
  data: WeatherResponse | null;
  retry: () => void;
  canEditSettings: boolean;
}) {
  return (
    <TileShell title="Wetter" icon={CloudSun} accent="bg-accent-calendar/12 text-accent-calendar">
      {!data ? (
        <div className="grid gap-3" aria-busy>
          <Skeleton className="h-12 w-32" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : data.status === "no-location" ? (
        <EmptyState
          icon={MapPin}
          title="Kein Wohnort hinterlegt"
          description="Hinterlege euren Wohnort, um echte Wetterdaten zu sehen."
          action={
            canEditSettings ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/einstellungen#wohnort">Wohnort festlegen</Link>
              </Button>
            ) : undefined
          }
        />
      ) : data.status === "error" ? (
        <EmptyState
          icon={CloudSun}
          title="Wetter nicht verfügbar"
          description={data.message}
          action={
            <Button size="sm" variant="outline" onClick={retry}>
              <RefreshCw className="size-4" aria-hidden /> Erneut versuchen
            </Button>
          }
        />
      ) : (
        <div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-4xl font-semibold tracking-tight tabular-nums">
                {Math.round(data.forecast.current.temperature)}°
              </p>
              <p className="mt-0.5 text-sm text-fg-muted">
                {data.forecast.current.label} · gefühlt {Math.round(data.forecast.current.apparentTemperature)}°
              </p>
            </div>
            <WeatherIcon icon={data.forecast.current.icon} isDay={data.forecast.current.isDay} className="size-12 text-accent-calendar" />
          </div>
          {data.location && (
            <p className="mt-2 flex items-center gap-1 text-[13px] text-fg-subtle">
              <MapPin className="size-3.5" aria-hidden /> {data.location}
            </p>
          )}
          <div className="no-scrollbar -mx-1 mt-4 flex gap-1 overflow-x-auto">
            {data.forecast.days.slice(0, 7).map((d, i) => (
              <div key={d.date} className="flex min-w-[44px] flex-1 flex-col items-center gap-1 rounded-md px-1 py-2 text-center">
                <span className="text-[12px] font-medium text-fg-muted">{i === 0 ? "Heute" : weekdayShort(d.date)}</span>
                <WeatherIcon icon={d.icon} className="size-5 text-fg-muted" />
                <span className="text-[13px] font-semibold tabular-nums">{Math.round(d.max)}°</span>
                <span className="text-[12px] text-fg-subtle tabular-nums">{Math.round(d.min)}°</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </TileShell>
  );
}
