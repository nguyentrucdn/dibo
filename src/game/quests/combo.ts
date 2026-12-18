import type { Poi, Vec2 } from '../../map/types';
import { comboTimeFor, createOrder, FEATURED_SHARE, MIN_ORDER_DIST_M } from '../orders';
import { createRng, type Rng } from '../rng';
import { STRINGS } from '../../strings';
import { chooseStart, dist, PICKUP_KINDS, reachable, stopFor, takeRng } from './common';
import type { QuestDef, QuestEnv, QuestState, Stop } from './types';

const NEXT_MIN_M = 150, NEXT_MAX_M = 400;
const MAX_MULT = 10;
const HAPPY_MOOD = 70, HAPPY_BONUS = 1.5;

export const comboCoins = (mult: number, secondsLeft: number, mood: number) =>
  Math.round((10 * mult + Math.ceil(Math.max(0, secondsLeft))) * (mood >= HAPPY_MOOD ? HAPPY_BONUS : 1));
export const comboStars = (chain: number): 0 | 1 | 2 | 3 => (chain >= 8 ? 3 : chain >= 4 ? 2 : chain >= 1 ? 1 : 0);

const mult = (q: QuestState) => Math.min(q.counters.order, MAX_MULT);

/** Dropoff ≥ 300 m from the pickup, with the usual 25% chance of a featured place. */
function pickDropoff(env: QuestEnv, rng: Rng, pickup: Poi, pois: Poi[]): Poi | null {
  const far = pois.filter(p => p.id !== pickup.id && dist(p.pos, pickup.pos) >= MIN_ORDER_DIST_M);
  const featured = far.filter(p => env.featured.has(p.id));
  const pool = featured.length && rng() < FEATURED_SHARE ? featured : far;
  return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
}

/** Next order near `pos` (150–400 m), else anywhere; never reusing `exclude`. Null if none can be made. */
function nextOrder(env: QuestEnv, rng: Rng, pos: Vec2, exclude: Set<string>): { pickup: Poi; dropoff: Poi } | null {
  const pois = env.map.pois.filter(p => !exclude.has(p.id) && reachable(env, p));
  const pickups = pois.filter(p => PICKUP_KINDS.has(p.kind));
  const near = pickups.filter(p => { const d = dist(p.pos, pos); return d >= NEXT_MIN_M && d <= NEXT_MAX_M; });
  for (const group of [near, pickups]) {
    const order = group.slice();
    while (order.length) {
      const pickup = order.splice(Math.floor(rng() * order.length), 1)[0];
      const dropoff = pickDropoff(env, rng, pickup, pois);
      if (dropoff) return { pickup, dropoff };
    }
  }
  return null;
}

function addOrder(q: QuestState, env: QuestEnv, n: number, pickup: Poi, dropoff: Poi, from: Vec2): number {
  const p = stopFor(env, pickup, 'pickup', `p${n}`, 0, 'active')!;
  const d = stopFor(env, dropoff, 'dropoff', `d${n}`, 0)!;
  q.stops.push(p, d);
  const t = comboTimeFor(dist(from, p.target) + dist(pickup.pos, dropoff.pos));
  q.timeLeftSec = t; q.totalTimeSec = t;
  return t;
}

/** Combo chain: orders keep coming; each one on time raises the multiplier. */
export const combo: QuestDef = {
  kind: 'combo',
  start(env, seed) {
    const rng = createRng(seed);
    const first = createOrder(env.map, rng, p => reachable(env, p), env.featured);
    const pickupTarget = stopFor(env, first.pickup, 'pickup', 'p1', 0)!.target;
    const start = chooseStart(env, rng, pickupTarget);
    const quest: QuestState = {
      kind: 'combo', stops: [], timeLeftSec: 0, totalTimeSec: 0, over: false,
      seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: { chain: 0, coins: 0, order: 1 },
    };
    addOrder(quest, env, 1, first.pickup, first.dropoff, start);
    return { quest, start };
  },
  onArrive(q, stop, env, ctx) {
    stop.status = 'done';
    const n = q.counters.order;
    if (stop.role === 'pickup') {
      q.stops.find(s => s.id === `d${n}`)!.status = 'active';
      return {};
    }
    q.counters.chain += 1;
    q.counters.coins += comboCoins(mult(q), q.timeLeftSec, ctx.packageMood);
    const used = new Set(q.stops.filter(s => s.id === `p${n}` || s.id === `d${n}`).map(s => s.poi.id));
    const next = nextOrder(env, takeRng(q), ctx.pos, used);
    if (!next) { q.over = 'exhausted'; return {}; }
    q.counters.order += 1;
    const t = addOrder(q, env, q.counters.order, next.pickup, next.dropoff, ctx.pos);
    return { resetMood: true, newChaosWindowSec: t };
  },
  result(q) {
    const chain = q.counters.chain;
    const fact = q.stops.find(s => s.role === 'dropoff' && s.status === 'done' && s.featured);
    const lines = [STRINGS.comboLine(chain, chain)];
    if (q.over === 'exhausted') lines.push(STRINGS.noMoreOrders);
    return { success: chain >= 1, stars: comboStars(chain), coins: q.counters.coins, lines, factPoiId: fact?.poi.id, chain };
  },
  hud(q) {
    const a: Stop | undefined = q.stops.find(s => s.status === 'active');
    const task = a ? (a.role === 'pickup' ? STRINGS.pickupAt(a.poi.name) : STRINGS.deliverTo(a.poi.name)) : '';
    return { task, badge: STRINGS.comboBadge(mult(q), q.counters.chain) };
  },
};
