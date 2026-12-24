import { nearestDrivablePoint, nearestRoadPoint, surfaceAt, type SpatialIndex } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { pushFx, type Fx } from './fx';

/**
 * What you can fly: the helicopter, the jet and the UFO (20 s each), and the Starfighter (for as long as you have it).
 * `cruise`: a plane never goes slower than this share of its speed; `turn`, `accel`: next to a car.
 */
export type Craft = 'heli' | 'jet' | 'ufo' | 'star';
export type FlyKind = 'fly' | 'jet' | 'ufo';
export const FLY_KINDS: FlyKind[] = ['fly', 'jet', 'ufo'];
export const CRAFT: Record<Craft, { speed: number; cruise?: number; turn?: number; accel?: number }> = {
  heli: { speed: 1.3 }, jet: { speed: 1.8, cruise: 0.6, turn: 0.65, accel: 2.5 }, star: { speed: 1.5, cruise: 0.6, turn: 0.75, accel: 2 }, ufo: { speed: 1.2, turn: 4, accel: 5 },
};
/** One flight in this many is a UFO; the rest are helicopters and jets by turns of luck. */
export const UFO_ODDS = 1 / 6;
/** The jet's bombs, one every so often through a dash, and the UFO's beam: how near, how long it holds and throws, how far and how hard. */
/** The Mech's jump, where it lands. */
export const STOMP = { r: 11, dmg: 5 };
export const JET = { everySec: 0.09, fuse: 0.45, blastR: 7, dmg: 4 };
export const UFO = { reachM: 10, liftSec: 0.7, throwSec: 0.35, throwM: 25, restSec: 0.8, blastR: 7, dmg: 6 };

/** Flying in Survival: for a while with a pickup, or for as long as you have the Gunship. */
export const FLIGHT = { sec: 20, firstSec: 45, againSec: 90, speed: 1.3, glideSpeed: 25, blinkSec: 3, safeSec: 1, discMinM: 40, discMaxM: 110 };
/** `up`: you're in the air. `sec`: what's left of a pickup's flight. `nextIn`: to the next disc. `glide`: the street it's taking you to, by itself. */
export type Flight = { up: boolean; sec: number; nextIn: number; glide: Vec2 | null; /** What the pickup was. */ craft: Exclude<Craft, 'star'>; /** Not a flight: you lost a ride that hovers over water, and are carried to a street. */ hop?: true };
export const newFlight = (): Flight => ({ up: false, sec: 0, nextIn: FLIGHT.firstSec, glide: null, craft: 'heli' });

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
  s.up = false; s.glide = null;
  if (s.hop) s.hop = undefined; else s.nextIn = FLIGHT.againSec;
  pushFx(fx, { k: 'touchDown', pos: { ...pos } });
}
const overSolid = (index: SpatialIndex, p: Vec2) => { const t = surfaceAt(index, p); return t === 'building' || t === 'water'; };
