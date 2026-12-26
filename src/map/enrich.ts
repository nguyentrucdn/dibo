import type { Area, MapData, Road } from './types';

const LOOKS = ['floors', 'tallM', 'roof', 'paint', 'roofPaint'] as const, WAYS = ['bridge', 'oneway', 'lanes'] as const;
const without = <T extends object>(o: T, keys: readonly (keyof T)[]): T => { const c = { ...o }; for (const k of keys) delete c[k]; return c; };
const only = <T extends object>(o: T | undefined, keys: readonly (keyof T)[]): Partial<T> => { const c: Partial<T> = {}; if (o) for (const k of keys) if (o[k] !== undefined) c[k] = o[k]; return c; };

/**
 * A built-in city's map with what only the 3D city uses taken from a `fresh` download: how high buildings are and
 * how they look, lanes, bridges, trees. Streets, houses and places stay as they were, so every game there plays the same.
 */
export function enrich(map: MapData, fresh: MapData): MapData {
  const areas = new Map<string, Area>(fresh.areas.map(a => [a.id, a])), roads = new Map<string, Road>(), base = (id: string) => id.split('.')[0];
  for (const r of fresh.roads) if (!roads.has(base(r.id))) roads.set(base(r.id), r);
  const { trees: _old, ...rest } = map;
  return {
    ...rest,
    areas: map.areas.map(a => (a.kind === 'building' ? { ...without(a, LOOKS), ...only(areas.get(a.id), LOOKS) } : a)),
    roads: map.roads.map(r => ({ ...without(r, WAYS), ...only(roads.get(base(r.id)), WAYS) })),
    ...(fresh.trees?.length ? { trees: fresh.trees } : {}),
  };
}
