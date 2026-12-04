"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useFamily } from "@/components/layout/family-provider";
import { formatLongDate, greetingFor, hourIn, todayIn } from "@/lib/dates";
import { hasAccess } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { resetDashboardLayout, saveDashboardLayout } from "./actions";
import { mergeLayout, moveTile, type TileState } from "./layout";
import { TILE_REGISTRY, type TileDefinition } from "./registry";
import { BirthdaysTile } from "./tiles/birthdays-tile";
import { EventsTile, type EventsTileData } from "./tiles/events-tile";
import { MealsTile, type MealsTileData } from "./tiles/meals-tile";
import { ShoppingTile, type ShoppingTileData } from "./tiles/shopping-tile";
import { BudgetTile, type BudgetTileData } from "./tiles/budget-tile";
import { ActivitiesTile, type ActivitiesTileData } from "./tiles/activities-tile";
import { RemindersTile, type RemindersTileData } from "./tiles/reminders-tile";
import { TasksTile, type TasksTileData } from "./tiles/tasks-tile";
import { FamilyTile } from "./tiles/family-tile";
import { SetupTile, type SetupStep } from "./tiles/setup-tile";
import { WeatherIcon } from "./tiles/weather-icon";
import { WeatherTile, useWeather } from "./tiles/weather-tile";

const DEFS = new Map(TILE_REGISTRY.map((t) => [t.id, t]));

export function Dashboard({
  initialLayout,
  setupSteps,
  events,
  tasks,
  meals,
  shopping,
  budget,
  activities,
  reminders,
}: {
  initialLayout: TileState[];
  setupSteps: SetupStep[];
  events: EventsTileData | null;
  tasks: TasksTileData | null;
  meals: MealsTileData | null;
  shopping: ShoppingTileData | null;
  budget: BudgetTileData | null;
  activities: ActivitiesTileData | null;
  reminders: RemindersTileData | null;
}) {
  const { me, family, permissions } = useFamily();
  const toast = useToast();
  const [layout, setLayout] = useState(initialLayout);
  const [optimisticLayout, setOptimisticLayout] = useOptimistic(layout);
  const [, startTransition] = useTransition();
  const [customizing, setCustomizing] = useState(false);
  const weather = useWeather(`${family.latitude},${family.longitude}`);

  const offered = (def: TileDefinition) => hasAccess(permissions[def.module], "read");
  const setupComplete = setupSteps.every((s) => s.done);

  const persist = (next: TileState[]) => {
    startTransition(async () => {
      setOptimisticLayout(next);
      const res = await saveDashboardLayout(next);
      if (res.error) toast(res.error, "error");
      else setLayout(next);
    });
  };

  const today = todayIn(family.timezone);
  const greeting = greetingFor(hourIn(family.timezone));

  const visibleTiles = optimisticLayout
    .map((t) => ({ state: t, def: DEFS.get(t.id)! }))
    .filter(({ state, def }) => state.visible && def.available && offered(def))
    .filter(({ def }) => !(def.id === "setup" && setupComplete));

  const current = weather.data?.status === "ok" ? weather.data.forecast.current : null;

  return (
    <div>
      {/* Kopfbereich */}
      <header className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-medium uppercase tracking-wide text-fg-subtle" suppressHydrationWarning>
            {formatLongDate(today)}
          </p>
          <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight" suppressHydrationWarning>
            {greeting}, {me.displayName}
          </h1>
          {current && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[15px] text-fg-muted">
              <WeatherIcon icon={current.icon} isDay={current.isDay} className="size-4" />
              {Math.round(current.temperature)}° · {current.label}
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={() => setCustomizing(true)} aria-label="Dashboard anpassen">
          <SlidersHorizontal className="size-4" aria-hidden />
          <span className="hidden sm:inline">Anpassen</span>
        </Button>
      </header>

      {/* Kacheln */}
      {visibleTiles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-strong p-10 text-center text-fg-muted">
          Alle Kacheln sind ausgeblendet.{" "}
          <button className="font-medium text-fg underline underline-offset-4" onClick={() => setCustomizing(true)}>
            Dashboard anpassen
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleTiles.map(({ def }) => (
            <div key={def.id} className={cn("animate-fade-in", def.span === 2 && "md:col-span-2")}>
              {def.id === "setup" && <SetupTile steps={setupSteps} />}
              {def.id === "weather" && (
                <WeatherTile data={weather.data} retry={weather.retry} canEditSettings={hasAccess(permissions.settings, "write")} />
              )}
              {def.id === "birthdays" && <BirthdaysTile />}
              {def.id === "family" && <FamilyTile />}
              {def.id === "events" && events && <EventsTile data={events} />}
              {def.id === "tasks" && tasks && <TasksTile data={tasks} />}
              {def.id === "meals" && meals && <MealsTile data={meals} />}
              {def.id === "shopping" && shopping && <ShoppingTile data={shopping} />}
              {def.id === "budget" && budget && <BudgetTile data={budget} />}
              {def.id === "activities" && activities && <ActivitiesTile data={activities} />}
              {def.id === "reminders" && reminders && <RemindersTile data={reminders} />}
            </div>
          ))}
        </div>
      )}

      <CustomizeSheet
        open={customizing}
        onOpenChange={setCustomizing}
        layout={optimisticLayout}
        isOffered={offered}
        onChange={persist}
        onReset={() =>
          startTransition(async () => {
            const res = await resetDashboardLayout();
            if (res.error) toast(res.error, "error");
            else {
              setLayout(mergeLayout([]));
              toast(res.message ?? "Zurückgesetzt");
              setCustomizing(false);
            }
          })
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Anpassen: Reihenfolge (Drag & Drop) und Sichtbarkeit
// ---------------------------------------------------------------------------

function CustomizeSheet({
  open,
  onOpenChange,
  layout,
  isOffered,
  onChange,
  onReset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: TileState[];
  isOffered: (def: TileDefinition) => boolean;
  onChange: (layout: TileState[]) => void;
  onReset: () => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const entries = layout.filter((t) => isOffered(DEFS.get(t.id)!));
  const available = entries.filter((t) => DEFS.get(t.id)!.available);
  const planned = entries.filter((t) => !DEFS.get(t.id)!.available);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = layout.findIndex((t) => t.id === active.id);
    const to = layout.findIndex((t) => t.id === over.id);
    onChange(moveTile(layout, from, to));
  };

  const toggle = (id: string, visible: boolean) => onChange(layout.map((t) => (t.id === id ? { ...t, visible } : t)));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Dashboard anpassen" description="Ziehe Kacheln in die gewünschte Reihenfolge und blende sie ein oder aus.">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={available.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <ul className="grid gap-2">
              {available.map((t) => (
                <SortableRow key={t.id} tile={t} def={DEFS.get(t.id)!} onToggle={toggle} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>

        {planned.length > 0 && (
          <>
            <p className="mb-2 mt-6 text-[13px] font-medium uppercase tracking-wide text-fg-subtle">Folgt mit weiteren Modulen</p>
            <ul className="grid gap-2">
              {planned.map((t) => {
                const def = DEFS.get(t.id)!;
                return (
                  <li key={t.id} className="flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3 opacity-70">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium">{def.title}</p>
                      <p className="text-[13px] text-fg-muted">{def.description}</p>
                    </div>
                    <Badge>Phase {def.phase}</Badge>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <Button variant="ghost" className="mt-5 w-full" onClick={onReset}>
          Standardansicht wiederherstellen
        </Button>
      </SheetContent>
    </Sheet>
  );
}

function SortableRow({
  tile,
  def,
  onToggle,
}: {
  tile: TileState;
  def: TileDefinition;
  onToggle: (id: string, visible: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tile.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-lg border border-border bg-surface px-2 py-2.5",
        isDragging && "relative z-10 shadow-pop",
      )}
    >
      <button
        type="button"
        className="inline-flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-subtle active:cursor-grabbing"
        aria-label={`${def.title} verschieben`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{def.title}</p>
        <p className="truncate text-[13px] text-fg-muted">{def.description}</p>
      </div>
      <Switch checked={tile.visible} onCheckedChange={(v) => onToggle(tile.id, v)} aria-label={`${def.title} anzeigen`} />
    </li>
  );
}
