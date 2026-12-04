"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CakeSlice, CheckSquare, ShoppingCart, Trash2, UtensilsCrossed } from "lucide-react";
import { WeatherIcon } from "@/features/dashboard/tiles/weather-icon";
import { cn } from "@/lib/utils";
import type { DisplayEvent, DisplayModel } from "./data";

const REFRESH_MS = 5 * 60_000;

function useClock(timezone: string) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (!now) return { time: "", date: "" };
  return {
    time: new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: timezone }).format(now),
    date: new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: timezone }).format(now),
  };
}

/** Bildschirm anlassen (wo unterstützt) und regelmäßig neu laden */
function useKiosk(today: string, timezone: string) {
  const router = useRouter();
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen");
      } catch {
        /* nicht unterstützt oder verweigert – Gerät selbst auf „nie sperren“ stellen */
      }
    };
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(() => {
      // Nach Mitternacht komplett neu laden, sonst nur die Daten
      const nowDay = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
      if (nowDay !== today) window.location.reload();
      else router.refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [router, today, timezone]);
}

function Panel({ title, icon, children, className }: { title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl bg-white/[0.06] p-5", className)}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white/55">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function EventList({ events, empty }: { events: DisplayEvent[]; empty: string }) {
  if (events.length === 0) return <p className="text-xl text-white/45">{empty}</p>;
  return (
    <ul className="grid gap-3">
      {events.slice(0, 9).map((e) => (
        <li key={e.key} className="flex gap-3">
          <span className="mt-1 w-1.5 shrink-0 self-stretch rounded-full" style={{ backgroundColor: e.color }} aria-hidden />
          <div className="min-w-0">
            <p className="text-[15px] font-medium tabular-nums text-white/60">{e.time}</p>
            <p className="truncate text-2xl font-semibold leading-tight">{e.title}</p>
            {(e.members.length > 0 || e.location) && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-white/55">
                {e.members.map((m) => (
                  <span key={m.name} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} aria-hidden />
                    {m.name}
                  </span>
                ))}
                {e.location && <span className="truncate">📍 {e.location}</span>}
              </p>
            )}
          </div>
        </li>
      ))}
      {events.length > 9 && <li className="text-lg text-white/45">+ {events.length - 9} weitere</li>}
    </ul>
  );
}

export function WallDisplay({ data }: { data: DisplayModel }) {
  const clock = useClock(data.timezone);
  useKiosk(data.today, data.timezone);
  const w = data.weather;
  const todayWeather = w?.days[0];

  return (
    <div className="dark min-h-dvh bg-[#0b0c0f] p-5 text-white sm:p-7">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-7xl font-semibold tabular-nums leading-none tracking-tight sm:text-8xl" suppressHydrationWarning>
            {clock.time || " "}
          </p>
          <p className="mt-2 text-2xl text-white/70" suppressHydrationWarning>
            {clock.date || " "}
          </p>
        </div>
        {w ? (
          <div className="flex items-center gap-4 text-right">
            <WeatherIcon icon={w.current.icon} isDay={w.current.isDay} className="size-16 text-white/85" />
            <div>
              <p className="text-5xl font-semibold tabular-nums">{Math.round(w.current.temperature)}°</p>
              <p className="text-lg text-white/60">
                {w.current.label}
                {todayWeather && ` · ${Math.round(todayWeather.min)}° / ${Math.round(todayWeather.max)}°`}
                {todayWeather?.precipitationProbability ? ` · ☔ ${todayWeather.precipitationProbability} %` : ""}
              </p>
              {data.location && <p className="text-sm text-white/40">{data.location}</p>}
            </div>
          </div>
        ) : (
          <p className="text-lg text-white/40">{data.location ? "Wetter gerade nicht verfügbar" : data.familyName}</p>
        )}
      </header>

      {data.waste.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-3">
          {data.waste.map((x, i) => (
            <p key={i} className="flex items-center gap-3 rounded-2xl px-5 py-3 text-2xl font-semibold" style={{ backgroundColor: `${x.color}33` }}>
              <Trash2 className="size-7" style={{ color: x.color }} aria-hidden />
              {x.when}: {x.title}
            </p>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3 md:grid-cols-2">
        <Panel title="Heute">
          <EventList events={data.todayEvents} empty="Keine Termine" />
        </Panel>
        <Panel title="Morgen">
          <EventList events={data.tomorrowEvents} empty="Keine Termine" />
        </Panel>
        <div className="grid content-start gap-5 md:col-span-2 md:grid-cols-2 lg:col-span-1 lg:grid-cols-1">
          {data.meals.length > 0 && (
            <Panel title="Essen heute" icon={<UtensilsCrossed className="size-4" aria-hidden />}>
              <ul className="grid gap-1.5">
                {data.meals.map((m, i) => (
                  <li key={i} className="text-xl">
                    <span className="text-white/50">{m.slot}:</span> {m.title}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {data.tasks.length > 0 && (
            <Panel title="Aufgaben" icon={<CheckSquare className="size-4" aria-hidden />}>
              <ul className="grid gap-1.5">
                {data.tasks.map((t, i) => (
                  <li key={i} className="text-xl">
                    <span className={cn(t.overdue && "text-amber-300")}>{t.title}</span>
                    {t.members.length > 0 && <span className="text-base text-white/50"> · {t.members.join(", ")}</span>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {data.shopping.count > 0 && (
            <Panel title={`Einkaufsliste · ${data.shopping.count}`} icon={<ShoppingCart className="size-4" aria-hidden />}>
              <p className="text-xl leading-relaxed text-white/85">
                {data.shopping.items.join(" · ")}
                {data.shopping.count > data.shopping.items.length && <span className="text-white/45"> · …</span>}
              </p>
            </Panel>
          )}
          {data.birthdays.length > 0 && (
            <Panel title="Geburtstage" icon={<CakeSlice className="size-4" aria-hidden />}>
              <ul className="grid gap-1.5">
                {data.birthdays.map((b) => (
                  <li key={b.name} className="text-xl">
                    {b.daysUntil === 0 ? "🎂 Heute" : b.daysUntil === 1 ? "Morgen" : `In ${b.daysUntil} Tagen`}: {b.name} ({b.turnsAge})
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {data.meals.length === 0 && data.tasks.length === 0 && data.shopping.count === 0 && data.birthdays.length === 0 && (
            <Panel title="Familie">
              <p className="text-xl text-white/45">Heute nichts weiter geplant.</p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
