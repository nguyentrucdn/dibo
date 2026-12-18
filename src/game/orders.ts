import type { MapData, Poi } from '../map/types';
import { pick, type Rng } from './rng';

export type Order = { pickup: Poi; dropoff: Poi; timeLimitSec: number };

export const MIN_ORDER_DIST_M = 300;
const PICKUP_KINDS = new Set(['shop', 'food', 'market']);
const dist = (a: Poi, b: Poi) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);

// Generous on purpose: ~4 m/s as the crow flies leaves room for detours, chaos and wrong turns.
export const timeLimitFor = (distM: number) => Math.min(300, Math.max(90, Math.round(distM / 4 + 40)));
/** Batch run: whole delivery route (nearest-neighbour tour), same pace, higher cap for 3–4 drops. */
export const batchTimeFor = (routeM: number) => Math.min(480, Math.max(90, Math.round(routeM / 4 + 40)));
/** Combo chain: one order (to the pickup + on to the drop), shorter than Classic so the chain keeps moving. */
export const comboTimeFor = (distM: number) => Math.min(240, Math.max(40, Math.round(distM / 4 + 20)));
/** Time for the ride from the start to the pickup, scaled by how far it is. */
export const pickupTimeFor = (distM: number) => Math.min(240, Math.max(40, Math.round(distM / 4 + 20)));

/** Share of runs whose dropoff is a featured place (one with a fact card). */
export const FEATURED_SHARE = 0.25;

export function createOrder(map: MapData, rng: Rng, isReachable: (p: Poi) => boolean = () => true, featured: ReadonlySet<string> = new Set()): Order {
  const pois = map.pois.filter(isReachable);
  const pickups = pois.filter(p => PICKUP_KINDS.has(p.kind));
  const make = (pickup: Poi, dropoff: Poi): Order => ({ pickup, dropoff, timeLimitSec: timeLimitFor(dist(pickup, dropoff)) });
  const stars = pois.filter(p => featured.has(p.id));
  if (stars.length && rng() < FEATURED_SHARE) {
    const dropoff = pick(rng, stars);
    const from = pickups.filter(p => p.id !== dropoff.id && dist(p, dropoff) >= MIN_ORDER_DIST_M);
    if (from.length) return make(pick(rng, from), dropoff);
  }
  if (pickups.length > 0 && pois.length > 1) {
    for (let i = 0; i < 50; i++) {
      const a = pick(rng, pickups), b = pick(rng, pois);
      if (a.id !== b.id && dist(a, b) >= MIN_ORDER_DIST_M) return make(a, b);
    }
    // Rare: valid pairs exist but random tries missed them.
    for (const a of pickups) {
      const far = pois.filter(b => dist(a, b) >= MIN_ORDER_DIST_M);
      if (far.length) return make(a, pick(rng, far));
    }
  }
  throw new Error('not enough POIs');
}
