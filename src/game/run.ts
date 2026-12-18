import { nearestDrivablePoint, type SpatialIndex, roadAt } from '../map/spatial';
import type { MapData, Poi, Vec2 } from '../map/types';
import { pickChaos } from './chaos/select';
import type { ChaosEvent } from './chaos/types';
import { revealAround, type Fog } from './fog';
import { createOrder, type Order, pickupTimeFor } from './orders';
import { createRng, pick } from './rng';
import type { RunResult } from './score';
import { stepVehicle, type DriveInput, type Vehicle } from './vehicle';

export type Phase = 'toPickup' | 'toDropoff' | 'delivered' | 'failed';
export type RunInput = DriveInput & { honk: boolean };
export type RunState = {
  phase: Phase;
  order: Order;
  /** Road points the player must reach (POIs can sit inside buildings). */
  targets: { pickup: Vec2; dropoff: Vec2 };
  vehicle: Vehicle;
  timeLeftSec: number;
  totalTimeSec: number;
  elapsedSec: number;
  packageMood: number;
  chaos: ChaosEvent[];
  chaosStarted: boolean[];
  /** Wall bumps cost time at most once per second, so leaning on a wall doesn't drain the clock. */
  bumpCooldownSec: number;
  fog: Fog;
};

export const ARRIVE_M = 15;
export const CRASH_SPEED = 4;   // m/s: slower wall contact is a nudge, not a crash
const MAX_POI_ROAD_DIST_M = 40;
/** Landmarks with fact cards may sit further from a road (Ngọc Sơn Temple is on an island ~110 m away). */
const MAX_FEATURED_ROAD_DIST_M = 150;
const VEHICLE_MAX_DT = 0.05;
const MIN_START_DIST_M = 150;
const MAX_DT = 0.1;
const BUMP_PENALTY_SEC = 2, BUMP_MOOD = -5;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const targetCache = new WeakMap<SpatialIndex, Map<string, Vec2 | null>>();

/** Drivable road point where a POI is picked up/delivered, or null if it's too far from any road. */
export function poiTarget(index: SpatialIndex, poi: Poi, featured = false): Vec2 | null {
  let cache = targetCache.get(index);
  if (!cache) targetCache.set(index, (cache = new Map()));
  const key = `${poi.id}|${featured}`;
  if (!cache.has(key)) cache.set(key, nearestDrivablePoint(index, poi.pos, featured ? MAX_FEATURED_ROAD_DIST_M : MAX_POI_ROAD_DIST_M)?.p ?? null);
  return cache.get(key)!;
}

export function startRun(map: MapData, index: SpatialIndex, fog: Fog, seed: number, level: number, featured: ReadonlySet<string> = new Set()): RunState {
  const rng = createRng(seed);
  const target = (p: Poi) => poiTarget(index, p, featured.has(p.id));
  const order = createOrder(map, rng, p => target(p) !== null, featured);
  const targets = { pickup: target(order.pickup)!, dropoff: target(order.dropoff)! };

  const starts = map.pois.filter(p => p.id !== order.pickup.id && dist(p.pos, order.pickup.pos) >= MIN_START_DIST_M && poiTarget(index, p) !== null);
  const startPos = starts.length ? poiTarget(index, pick(rng, starts))! : nearestDrivablePoint(index, map.roads[0].pts[0], 1000)?.p ?? map.roads[0].pts[0];
  // Face along the street (whichever way is closer to the pickup), not straight at it through buildings.
  const bearing = Math.atan2(targets.pickup.y - startPos.y, targets.pickup.x - startPos.x);
  const street = roadAt(index, startPos);
  let heading = bearing;
  if (street) {
    const along = Math.atan2(street.dir.y, street.dir.x);
    heading = Math.cos(along - bearing) >= 0 ? along : along + Math.PI;
  }

  const totalTimeSec = order.timeLimitSec + pickupTimeFor(dist(startPos, targets.pickup));
  const chaos = pickChaos(map, rng, level, totalTimeSec);
  return {
    phase: 'toPickup', order, targets,
    vehicle: { pos: { ...startPos }, heading, speed: 0, wobbleSec: 0 },
    timeLeftSec: totalTimeSec, totalTimeSec, elapsedSec: 0, packageMood: 100,
    chaos, chaosStarted: chaos.map(() => false), bumpCooldownSec: 0, fog,
  };
}

export function stepRun(s: RunState, input: RunInput, dtSec: number, index: SpatialIndex): RunState {
  if (s.phase === 'delivered' || s.phase === 'failed') return s;
  const dt = Math.min(Math.max(dtSec, 0), MAX_DT);
  s.elapsedSec += dt;

  // Sub-step the vehicle so slow frames don't lose distance while the clock runs at full speed.
  const n = Math.ceil(dt / VEHICLE_MAX_DT);
  // Only a real crash costs anything; leaning on a wall at walking pace while turning is free.
  let bumped = false;
  for (let i = 0; i < n; i++) {
    const moved = stepVehicle(s.vehicle, input, dt / n, index);
    s.vehicle = moved.v;
    bumped ||= moved.impactSpeed >= CRASH_SPEED;
  }
  let penalty = 0, mood = 0;
  s.bumpCooldownSec = Math.max(0, s.bumpCooldownSec - dt);
  if (bumped && s.bumpCooldownSec === 0) { penalty += BUMP_PENALTY_SEC; mood += BUMP_MOOD; s.bumpCooldownSec = 1; }

  s.chaos.forEach((ev, i) => {
    if (!s.chaosStarted[i] && s.elapsedSec >= ev.startAtSec) { s.chaosStarted[i] = true; ev.active = true; }
    const fx = ev.update(dt, s.vehicle);
    penalty += fx.timePenaltySec; mood += fx.moodDelta;
    if (fx.bumped) s.vehicle = { ...s.vehicle, speed: s.vehicle.speed * -0.3, wobbleSec: 0.6 };
    if (input.honk && ev.active && ev.onHonk) penalty += ev.onHonk(s.vehicle).timePenaltySec;
  });

  s.packageMood = Math.max(0, Math.min(100, s.packageMood + mood));
  s.timeLeftSec = Math.max(0, s.timeLeftSec - dt - penalty);
  revealAround(s.fog, s.vehicle.pos);

  if (s.phase === 'toPickup' && dist(s.vehicle.pos, s.targets.pickup) <= ARRIVE_M) s.phase = 'toDropoff';
  else if (s.phase === 'toDropoff' && dist(s.vehicle.pos, s.targets.dropoff) <= ARRIVE_M) s.phase = 'delivered';
  if (s.phase !== 'delivered' && s.timeLeftSec <= 0) s.phase = 'failed';
  return s;
}

export function goalArrow(s: RunState): number {
  const t = s.phase === 'toPickup' ? s.targets.pickup : s.targets.dropoff;
  return Math.atan2(t.y - s.vehicle.pos.y, t.x - s.vehicle.pos.x);
}

export function finishRun(s: RunState): RunResult {
  return { delivered: s.phase === 'delivered', timeLeftSec: s.timeLeftSec, timeLimitSec: s.totalTimeSec, packageMood: s.packageMood };
}
