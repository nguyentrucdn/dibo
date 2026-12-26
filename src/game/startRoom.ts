import { roadAt, surfaceAt, type SpatialIndex } from '../map/spatial';
import type { MapData, Vec2 } from '../map/types';

/** A start needs this much between the houses (m), and this much free street before you and behind you. */
const ACROSS_M = 7, AHEAD_M = 20, BEHIND_M = 8;
/** It moves at most this far, to a spot at least so near to anything it must keep away from (or as near as it was). */
const LOOK_M = 160, KEEP_M = 50, STEP_M = 4;

const free = (index: SpatialIndex, p: Vec2, dir: number, most: number) => {
  for (let m = 0.5; m <= most; m += 0.5) { const s = surfaceAt(index, { x: p.x + Math.cos(dir) * m, y: p.y + Math.sin(dir) * m }); if (s === 'building' || s === 'water') return m - 0.5; }
  return most;
};
/** How much room there is at `p` for someone facing `heading` (m): between the houses at both sides, and straight ahead. */
export const roomAt = (index: SpatialIndex, p: Vec2, heading: number) => ({ across: free(index, p, heading + Math.PI / 2, 20) + free(index, p, heading - Math.PI / 2, 20), ahead: free(index, p, heading, 40) });

const open = (index: SpatialIndex, p: Vec2) => {
  if (surfaceAt(index, p) !== 'road') return false;
  const dir = roadAt(index, p)!.dir, along = Math.atan2(dir.y, dir.x), a = roomAt(index, p, along); if (a.across < ACROSS_M) return false;
  const back = roomAt(index, p, along + Math.PI).ahead; return Math.max(a.ahead, back) >= AHEAD_M && Math.min(a.ahead, back) >= BEHIND_M;
};
/** Where to start instead of `start`, if that is a crack between houses or a dead end: the nearest street with room, not up close to any of `away`. */
export function openStart(map: MapData, index: SpatialIndex, start: Vec2, away: readonly Vec2[]): Vec2 {
  if (open(index, start)) return start;
  const far = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y), spots: { p: Vec2; m: number }[] = [];
  for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], n = Math.max(1, Math.ceil(far(a, b) / STEP_M));
    for (let j = 0; j < n; j++) { const p = { x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n }, m = far(p, start); if (m <= LOOK_M) spots.push({ p, m }); }
  }
  return spots.sort((a, b) => a.m - b.m).find(({ p }) => away.every(q => far(p, q) >= Math.min(KEEP_M, far(start, q))) && open(index, p))?.p ?? start;
}
