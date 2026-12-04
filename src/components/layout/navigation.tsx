"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, Moon, Settings, Sun, SunMoon } from "lucide-react";
import { useTheme } from "next-themes";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { Logo, LogoMark } from "@/components/brand/logo";
import { signOut } from "@/features/auth/actions";
import { NAV_AREAS, hasAccess, type NavArea } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { useFamily } from "./family-provider";
import { NAV_ICONS } from "./nav-icons";

function useVisibleAreas() {
  const { permissions, me } = useFamily();
  // Betreuungspersonen sehen freigegebene Dokumente, auch ohne Modulrecht
  return NAV_AREAS.filter((a) => hasAccess(permissions[a.module], "read") || (a.key === "documents" && me.role === "caregiver"));
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function usePlannedNotice() {
  const toast = useToast();
  return (area: NavArea) => toast(`${area.label} wird in Phase ${area.phase} umgesetzt.`, "info");
}

// ---------------------------------------------------------------------------
// Desktop / Tablet: Seitenleiste
// ---------------------------------------------------------------------------

export function Sidebar() {
  const pathname = usePathname();
  const areas = useVisibleAreas();
  const { family, me, permissions } = useFamily();
  const notice = usePlannedNotice();

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface/60 px-3 py-5 backdrop-blur lg:flex">
      <div className="px-3">
        <Logo />
        <p className="mt-1 truncate pl-[42px] text-[13px] text-fg-muted">{family.name}</p>
      </div>

      <nav className="mt-7 flex flex-1 flex-col gap-0.5" aria-label="Hauptnavigation">
        {areas.map((area) => {
          const Icon = NAV_ICONS[area.key];
          const active = isActive(pathname, area.href);
          const content = (
            <>
              <span
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-md",
                  active ? cn(area.accentBg, "text-white") : cn("bg-surface-2", area.accent),
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="flex-1">{area.label}</span>
              {area.status === "planned" && <Badge className="text-[11px]">Phase {area.phase}</Badge>}
            </>
          );
          const cls = cn(
            "flex h-10 items-center gap-3 rounded-md px-3 text-[14px] font-medium transition-colors",
            active ? "bg-surface-2 text-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
            area.status === "planned" && "opacity-60",
          );
          return area.status === "available" ? (
            <Link key={area.key} href={area.href} className={cls} aria-current={active ? "page" : undefined}>
              {content}
            </Link>
          ) : (
            <button key={area.key} type="button" className={cn(cls, "text-left")} onClick={() => notice(area)}>
              {content}
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-0.5 border-t border-border pt-3">
        {hasAccess(permissions.settings, "read") && (
          <Link
            href="/einstellungen"
            className={cn(
              "flex h-10 items-center gap-3 rounded-md px-3 text-[14px] font-medium text-fg-muted hover:bg-surface-2 hover:text-fg",
              isActive(pathname, "/einstellungen") && "bg-surface-2 text-fg",
            )}
          >
            <Settings className="size-4" aria-hidden /> Einstellungen
          </Link>
        )}
        <div className="mt-2 flex items-center gap-3 px-3">
          <Avatar name={me.displayName} color={me.color} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{me.displayName}</p>
          </div>
          <ThemeToggle compact />
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// iPhone: obere Leiste und Tab-Leiste
// ---------------------------------------------------------------------------

export function MobileTopBar() {
  const { family, me } = useFamily();
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-bg/85 pt-safe backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoMark className="size-7" />
          <span className="truncate text-[15px] font-semibold tracking-tight">{family.name}</span>
        </div>
        <Link href="/einstellungen" aria-label="Profil und Einstellungen" className="rounded-full">
          <Avatar name={me.displayName} color={me.color} size="sm" />
        </Link>
      </div>
    </header>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const areas = useVisibleAreas();
  const [moreOpen, setMoreOpen] = useState(false);
  const notice = usePlannedNotice();
  const { permissions } = useFamily();

  const primary = areas.filter((a) => a.primaryMobile);
  const secondary = areas.filter((a) => !a.primaryMobile);
  const moreActive = secondary.some((a) => isActive(pathname, a.href)) || isActive(pathname, "/einstellungen");

  const tabCls = "flex flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] font-medium";

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-bg/90 pb-safe backdrop-blur-xl lg:hidden"
        aria-label="Hauptnavigation"
      >
        <div className="mx-auto flex h-[58px] max-w-lg">
          {primary.map((area) => {
            const Icon = NAV_ICONS[area.key];
            const active = isActive(pathname, area.href);
            const inner = (
              <>
                <Icon className={cn("size-[22px]", active ? area.accent : "text-fg-subtle")} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                <span className={active ? "text-fg" : "text-fg-subtle"}>{area.label}</span>
              </>
            );
            return area.status === "available" ? (
              <Link key={area.key} href={area.href} className={tabCls} aria-current={active ? "page" : undefined}>
                {inner}
              </Link>
            ) : (
              <button key={area.key} type="button" className={cn(tabCls, "opacity-45")} onClick={() => notice(area)}>
                {inner}
              </button>
            );
          })}
          <button type="button" className={tabCls} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
            <Menu className={cn("size-[22px]", moreActive ? "text-fg" : "text-fg-subtle")} aria-hidden />
            <span className={moreActive ? "text-fg" : "text-fg-subtle"}>Mehr</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent title="Mehr">
          <div className="grid grid-cols-3 gap-2.5">
            {secondary.map((area) => {
              const Icon = NAV_ICONS[area.key];
              const cls = cn(
                "flex flex-col items-center gap-2 rounded-lg border border-border bg-surface px-2 py-4 text-[13px] font-medium",
                area.status === "planned" && "opacity-55",
              );
              const inner = (
                <>
                  <span className={cn("inline-flex size-10 items-center justify-center rounded-lg text-white", area.accentBg)}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {area.label}
                  {area.status === "planned" && <span className="-mt-1 text-[11px] font-normal text-fg-subtle">Phase {area.phase}</span>}
                </>
              );
              return area.status === "available" ? (
                <Link key={area.key} href={area.href} className={cls} onClick={() => setMoreOpen(false)}>
                  {inner}
                </Link>
              ) : (
                <button key={area.key} type="button" className={cls} onClick={() => notice(area)}>
                  {inner}
                </button>
              );
            })}
          </div>

          <div className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border">
            {hasAccess(permissions.settings, "read") && (
              <Link href="/einstellungen" onClick={() => setMoreOpen(false)} className="flex h-12 items-center gap-3 bg-surface px-4 text-[15px]">
                <Settings className="size-5 text-fg-muted" aria-hidden /> Einstellungen
              </Link>
            )}
            <div className="flex h-12 items-center justify-between bg-surface px-4 text-[15px]">
              <span className="flex items-center gap-3">
                <SunMoon className="size-5 text-fg-muted" aria-hidden /> Darstellung
              </span>
              <ThemeToggle />
            </div>
            <form action={signOut}>
              <button type="submit" className="flex h-12 w-full items-center gap-3 bg-surface px-4 text-[15px] text-danger">
                <LogOut className="size-5" aria-hidden /> Abmelden
              </button>
            </form>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Darstellung (hell / dunkel / System)
// ---------------------------------------------------------------------------

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const options = [
    { key: "light", label: "Hell", Icon: Sun },
    { key: "dark", label: "Dunkel", Icon: Moon },
    { key: "system", label: "System", Icon: SunMoon },
  ] as const;

  if (compact) {
    const order = ["light", "dark", "system"] as const;
    const current = options.find((o) => o.key === theme) ?? options[2];
    const next = order[(order.indexOf(current.key) + 1) % order.length];
    return (
      <button
        type="button"
        onClick={() => setTheme(next)}
        className="inline-flex size-9 items-center justify-center rounded-full text-fg-muted hover:bg-surface-2"
        aria-label={`Darstellung: ${current.label}`}
        suppressHydrationWarning
      >
        <current.Icon className="size-4" aria-hidden />
      </button>
    );
  }

  return (
    <div className="flex gap-0.5 rounded-md bg-surface-2 p-0.5" role="radiogroup" aria-label="Darstellung">
      {options.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={theme === key}
          aria-label={label}
          onClick={() => setTheme(key)}
          className={cn(
            "inline-flex h-8 w-9 items-center justify-center rounded-[6px] text-fg-muted",
            theme === key && "bg-surface text-fg shadow-card",
          )}
          suppressHydrationWarning
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}
