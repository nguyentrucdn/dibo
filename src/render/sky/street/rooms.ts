import { pointInRing } from '../../../map/spatial';
import type { Area, Vec2 } from '../../../map/types';

/** Where something big stands (a castle, a headquarters), `r` metres round. */
export type Room = Vec2 & { r: number };
export const inRoom = (rooms: readonly Room[], p: Vec2): boolean => rooms.some(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 1);
/** Houses wholly in such a place are gone; those that reach into it are down to low walls (the rules still have them, so something must show it). */
export function makeRoom(houses: Area[], rooms: readonly Room[]): Area[] {
  if (!rooms.length) return houses;
  return houses.flatMap(b => {
    const how = Math.max(...rooms.map(q => { const near = b.ring.filter(p => Math.hypot(p.x - q.x, p.y - q.y) < q.r).length; return near === b.ring.length ? 2 : near || pointInRing(q, b.ring) ? 1 : 0; }));
    return how === 2 ? [] : how === 1 ? [{ ...b, low: true as const }] : [b];
  });
}
