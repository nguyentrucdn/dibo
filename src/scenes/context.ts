import type { Fog } from '../game/fog';
import type { SaveData } from '../game/save';
import type { CityDef } from '../map/cities';
import type { SpatialIndex } from '../map/spatial';
import type { MapData } from '../map/types';

export type Fact = { title: string; fact: string };
/** `travel`: playing the levels of a Travel the world stop. `breakthrough`: a stage of a Breakthrough run. */
export type GameCtx = { city: CityDef; map: MapData; index: SpatialIndex; facts: Record<string, Fact>; save: SaveData; fog: Fog; storage: Storage; travel?: boolean; breakthrough?: boolean };

let ctx: GameCtx | null = null;
export const setCtx = (c: GameCtx) => { ctx = c; };
export const getCtx = (): GameCtx => {
  if (!ctx) throw new Error('game context not ready');
  return ctx;
};

/** localStorage can throw (sandboxed iframes, privacy modes); fall back to memory. */
export function safeStorage(): Storage {
  try {
    const s = window.localStorage;
    s.setItem('dibo.probe', '1'); s.removeItem('dibo.probe');
    return s;
  } catch {
    const m = new Map<string, string>();
    return {
      get length() { return m.size; }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null,
      getItem: k => m.get(k) ?? null, removeItem: k => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); },
    };
  }
}
