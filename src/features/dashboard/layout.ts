import { z } from "zod";
import { TILE_REGISTRY, type TileId } from "./registry";

export interface TileState {
  id: TileId;
  visible: boolean;
}

const storedSchema = z.array(z.object({ id: z.string(), visible: z.boolean() }));

/**
 * Führt das gespeicherte Layout mit der Kachel-Registry zusammen:
 * - unbekannte/entfernte Kacheln werden verworfen
 * - Duplikate werden entfernt
 * - neue Kacheln werden mit Standard-Sichtbarkeit angehängt
 */
export function mergeLayout(stored: unknown): TileState[] {
  const parsed = storedSchema.safeParse(stored);
  const known = new Set<string>(TILE_REGISTRY.map((t) => t.id));
  const seen = new Set<string>();
  const result: TileState[] = [];

  for (const entry of parsed.success ? parsed.data : []) {
    if (!known.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push({ id: entry.id as TileId, visible: entry.visible });
  }
  for (const def of TILE_REGISTRY) {
    if (!seen.has(def.id)) result.push({ id: def.id, visible: def.defaultVisible });
  }
  return result;
}

export function moveTile(layout: TileState[], from: number, to: number): TileState[] {
  if (from === to || from < 0 || to < 0 || from >= layout.length || to >= layout.length) return layout;
  const next = [...layout];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export const layoutSchema = z
  .array(z.object({ id: z.enum(TILE_REGISTRY.map((t) => t.id) as [TileId, ...TileId[]]), visible: z.boolean() }))
  .max(TILE_REGISTRY.length);
