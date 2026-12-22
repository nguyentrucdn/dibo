import { mapCache } from '../../map/mapCaches';
import { nearestDrivablePoint, type SpatialIndex } from '../../map/spatial';
import type { Poi, Vec2 } from '../../map/types';
import { createRng, pick, type Rng } from '../rng';
import type { QuestEnv, Stop } from './types';

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const MAX_POI_ROAD_DIST_M = 40;
/** Landmarks with fact cards may sit further from a road (Ngọc Sơn Temple is on an island ~110 m away). */
const MAX_FEATURED_ROAD_DIST_M = 150;
const MIN_START_DIST_M = 150;
export const PICKUP_KINDS: ReadonlySet<string> = new Set(['shop', 'food', 'market']);

const targetCache = mapCache<SpatialIndex, Map<string, Vec2 | null>>();

/** Drivable road point where a POI is picked up/delivered, or null if it's too far from any road. */
export function poiTarget(index: SpatialIndex, poi: Poi, featured = false): Vec2 | null {
  let cache = targetCache.get(index);
  if (!cache) targetCache.set(index, (cache = new Map()));
  const key = `${poi.id}|${featured}`;
  if (!cache.has(key)) cache.set(key, nearestDrivablePoint(index, poi.pos, featured ? MAX_FEATURED_ROAD_DIST_M : MAX_POI_ROAD_DIST_M)?.p ?? null);
  return cache.get(key)!;
}

export const reachable = (env: QuestEnv, p: Poi) => poiTarget(env.index, p, env.featured.has(p.id)) !== null;

/** An rng seeded from the quest's random state; advances that state so the next call differs. */
export function takeRng(q: { seed: number }): Rng {
  const rng = createRng(q.seed);
  q.seed = Math.floor(rng() * 2 ** 32) >>> 0;
  return rng;
}

export function stopFor(env: QuestEnv, poi: Poi, role: Stop['role'], id: string, num: number, status: Stop['status'] = 'waiting'): Stop | null {
  const featured = env.featured.has(poi.id);
  const target = poiTarget(env.index, poi, featured);
  return target ? { id, role, poi, target: { ...target }, status, num, featured } : null;
}

/** Start at a reachable POI ≥ 150 m from the first target; else the nearest drivable point to the first road. */
export function chooseStart(env: QuestEnv, rng: Rng, firstTarget: Vec2): Vec2 {
  const starts = env.map.pois.filter(p => dist(p.pos, firstTarget) >= MIN_START_DIST_M && poiTarget(env.index, p) !== null);
  if (starts.length) return { ...poiTarget(env.index, pick(rng, starts))! };
  const r0 = env.map.roads[0].pts[0];
  return { ...(nearestDrivablePoint(env.index, r0, 1000)?.p ?? r0) };
}
