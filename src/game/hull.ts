import type { Vec2 } from '../map/types';

/**
 * A vehicle's body for hits: a capsule along its heading (a segment a–b, widened by r), about the size it is drawn
 * on the flat map (~12 m long, ~6 m wide on screen; a little smaller, so near misses stay misses). In 3D: see `bodyOf`.
 */
export type Hull = { a: Vec2; b: Vec2; r: number };
export type BodySize = { halfLen: number; r: number };
export const HULL: BodySize = { halfLen: 3, r: 1.1 };

export function hullAt(pos: Vec2, heading: number, size: BodySize = HULL): Hull {
  const dx = Math.cos(heading) * size.halfLen, dy = Math.sin(heading) * size.halfLen;
  return { a: { x: pos.x - dx, y: pos.y - dy }, b: { x: pos.x + dx, y: pos.y + dy }, r: size.r };
}

/** Just a point (the old rule: things hit within their own radius of it). */
export const pointHull = (p: Vec2): Hull => ({ a: p, b: p, r: 0 });

export function distToSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** How far `p` is from the body's surface (0 = touching or inside). */
export const distToHull = (p: Vec2, h: Hull) => Math.max(0, distToSeg(p, h.a, h.b) - h.r);

/** How far (× its size) a monster's own body reaches. */
export const MONSTER_REACH_M = 1.6;
/** A monster (of size `size`) at `pos` touches the body. */
export const monsterTouches = (pos: Vec2, size: number, h: Hull) => distToHull(pos, h) <= MONSTER_REACH_M * size;

/** At least this far off your own way (rad). */
const CROSS_RAD = 0.9;
/** `dir`, turned if need be to cross your way (`facing`): in a street with houses on both sides, driving on gets you out. */
export function across(dir: number, facing: number): number {
  const rel = Math.atan2(Math.sin(dir - facing), Math.cos(dir - facing));
  return facing + (rel < 0 ? -1 : 1) * Math.max(CROSS_RAD, Math.min(Math.PI - CROSS_RAD, Math.abs(rel)));
}
