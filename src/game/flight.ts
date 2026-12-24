import { nearestDrivablePoint, nearestRoadPoint, surfaceAt, type SpatialIndex } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { pushFx, type Fx } from './fx';

/** Flying in Survival: for a while with a pickup, or for as long as you have the Gunship. */
export const FLIGHT = { sec: 20, firstSec: 45, againSec: 90, speed: 1.3, glideSpeed: 25, blinkSec: 3, safeSec: 1, discMinM: 40, discMaxM: 110 };
/** `up`: you're in the air. `sec`: what's left of a pickup's flight. `nextIn`: to the next disc. `glide`: the street it's taking you to, by itself. */
export type Flight = { up: boolean; sec: number; nextIn: number; glide: Vec2 | null };
export const newFlight = (): Flight => ({ up: false, sec: 0, nextIn: FLIGHT.firstSec, glide: null });

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const LAND_M = 0.5, SEEK_M = 150;

/** One step: take off, fly, and at the end land where you are, or glide to the nearest street from over a roof or water. */
export function stepFlight(s: Flight, dt: number, gunship: boolean, index: SpatialIndex, pos: Vec2, fx: Fx[]): void {
  s.sec = Math.max(0, s.sec - dt);
  if (s.sec > 0 || gunship) {
    if (!s.up) pushFx(fx, { k: 'takeOff', pos: { ...pos } });
    s.up = true; s.glide = null;
    return;
  }
  if (!s.up) { s.nextIn = Math.max(0, s.nextIn - dt); return; }
  if (s.glide ? dist(pos, s.glide) > LAND_M : overSolid(index, pos)) {
    s.glide ??= (nearestDrivablePoint(index, pos, SEEK_M) ?? nearestRoadPoint(index, pos)).p;
    return;
  }
  s.up = false; s.glide = null; s.nextIn = FLIGHT.againSec;
  pushFx(fx, { k: 'touchDown', pos: { ...pos } });
}
const overSolid = (index: SpatialIndex, p: Vec2) => { const t = surfaceAt(index, p); return t === 'building' || t === 'water'; };
