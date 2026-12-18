import type { Poi, Vec2 } from '../../map/types';
import { MAX_SPEED } from '../vehicle';
import { createRng, type Rng } from '../rng';
import { STRINGS } from '../../strings';
import { dist, PICKUP_KINDS, reachable, stopFor, takeRng } from './common';
import type { QuestDef, QuestEnv, QuestState, RiderKind, Stop } from './types';

/** Taxi!: a 4-minute shift; passengers tip for driving the way they like. */
export const TAXI_TIME_SEC = 240;
export const PICKUP_MIN_M = 80, PICKUP_MAX_M = 400, DROP_MIN_M = 300, DROP_MAX_M = 900;
export const RIDERS: Record<RiderKind, { startTip: number }> = { hurry: { startTip: 10 }, carsick: { startTip: 10 }, party: { startTip: 2 } };
const RIDER_KINDS: RiderKind[] = ['hurry', 'carsick', 'party'];
const HURRY_EVERY_SEC = 4, PARTY_EVERY_SEC = 2, PARTY_MAX_TIP = 15, PARTY_SPEED = 0.75 * MAX_SPEED;
const CRASH_TIP = 2, SHARP_TURN_RATE = Math.PI / 3, SHARP_TURN_SPEED = 8;
const BUBBLE_SEC = 2, BUBBLE_EVERY_SEC = 3;
/** Frame times summed up land a hair short of whole seconds. */
const EPS = 1e-6;

export const fareFor = (distM: number, tip: number) => 5 + Math.round(distM / 100) + tip;
export const taxiStars = (fares: number): 0 | 1 | 2 | 3 => (fares >= 60 ? 3 : fares >= 35 ? 2 : fares >= 15 ? 1 : 0);

const pickups = (env: QuestEnv) => env.map.pois.filter(p => PICKUP_KINDS.has(p.kind) && reachable(env, p));
const inRange = (pois: Poi[], from: Vec2, min: number, max: number) => pois.filter(p => { const d = dist(p.pos, from); return d >= min && d <= max; });
const any = <T>(rng: Rng, xs: T[]) => xs[Math.floor(rng() * xs.length)];

/** A passenger near `from` and a drop 300–900 m on (falling back to anywhere reachable); null if none. */
function nextFare(env: QuestEnv, rng: Rng, from: Vec2, n: number): Stop[] | null {
  const ps = pickups(env);
  const all = env.map.pois.filter(p => reachable(env, p));
  for (const group of [inRange(ps, from, PICKUP_MIN_M, PICKUP_MAX_M), ps]) {
    const order = group.slice();
    while (order.length) {
      const pickup = order.splice(Math.floor(rng() * order.length), 1)[0];
      const others = all.filter(p => p.id !== pickup.id);
      const drops = inRange(others, pickup.pos, DROP_MIN_M, DROP_MAX_M);
      const pool = drops.length ? drops : others.filter(p => dist(p.pos, pickup.pos) >= DROP_MIN_M);
      if (!pool.length) continue;
      const p = stopFor(env, pickup, 'pickup', `p${n}`, 0, 'active'), d = stopFor(env, any(rng, pool), 'dropoff', `d${n}`, 0);
      if (p && d) return [p, d];
    }
  }
  return null;
}

/** Point to start a shift: on the road at a place 80–400 m from the first passenger (else near them). */
function startNear(env: QuestEnv, rng: Rng, pickup: Stop): Vec2 {
  const spots = env.map.pois.filter(p => p.id !== pickup.poi.id && reachable(env, p))
    .map(p => stopFor(env, p, 'pickup', 's', 0)!.target)
    .filter(t => { const d = dist(t, pickup.target); return d >= PICKUP_MIN_M && d <= PICKUP_MAX_M; });
  return { ...(spots.length ? any(rng, spots) : pickup.target) };
}

const riding = (q: QuestState) => q.stops.some(s => s.role === 'dropoff' && s.status === 'active');

function newRider(q: QuestState) {
  const t = q.taxi!, rider = any(takeRng(q), RIDER_KINDS);
  Object.assign(t, { rider, tip: RIDERS[rider].startTip, tipClock: 0, turnCooldown: 0 });
}

function changeTip(q: QuestState, delta: number) {
  const t = q.taxi!, max = t.rider === 'party' ? PARTY_MAX_TIP : Infinity;
  const tip = Math.max(0, Math.min(max, t.tip + delta));
  if (tip === t.tip) return;
  t.tip = tip;
  if (t.bubbleCooldown === 0) {
    t.bubble = { text: any(takeRng(q), STRINGS.riderLines[t.rider]), ttl: BUBBLE_SEC };
    t.bubbleCooldown = BUBBLE_EVERY_SEC;
  }
}

export const taxi: QuestDef = {
  kind: 'taxi',
  start(env, seed) {
    const rng = createRng(seed);
    const quest: QuestState = {
      kind: 'taxi', stops: [], timeLeftSec: TAXI_TIME_SEC, totalTimeSec: TAXI_TIME_SEC, over: false,
      seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: {},
      taxi: { rider: 'hurry', tip: 0, tipClock: 0, turnCooldown: 0, lastHeading: 0, fares: 0, served: 0, bestTip: 0, bubble: null, bubbleCooldown: 0 },
    };
    const ps = pickups(env);
    const first = ps.length ? nextFare(env, rng, any(rng, ps).pos, 1) : null;
    if (!first) {
      // Nothing to pick up on this map: the shift ends on the first tick.
      const r0 = env.map.roads[0]?.pts[0] ?? { x: 0, y: 0 };
      return { quest, start: { ...r0 } };
    }
    quest.stops.push(...first);
    newRider(quest);
    return { quest, start: startNear(env, rng, first[0]) };
  },
  onArrive(q, stop, env, { pos }) {
    const t = q.taxi!;
    stop.status = 'done';
    if (stop.role === 'pickup') {
      const drop = q.stops.find(s => s.role === 'dropoff' && s.status === 'waiting' && s.id === `d${stop.id.slice(1)}`);
      if (drop) drop.status = 'active';
      Object.assign(t, { tip: RIDERS[t.rider].startTip, tipClock: 0, turnCooldown: 0 });
      return {};
    }
    const pickup = q.stops.find(s => s.id === `p${stop.id.slice(1)}`)!;
    t.fares += fareFor(dist(pickup.target, stop.target), t.tip);
    t.served += 1;
    t.bestTip = Math.max(t.bestTip, t.tip);
    const next = nextFare(env, takeRng(q), pos, t.served + 1);
    if (!next) { q.over = 'exhausted'; return {}; }
    q.stops = q.stops.filter(s => s.status !== 'done');
    q.stops.push(...next);
    newRider(q);
    return {};
  },
  tick(q, dt, _env, { heading, speed, crashed }) {
    const t = q.taxi!;
    if (!q.stops.length) { q.over = 'exhausted'; return; }
    t.bubbleCooldown = Math.max(0, t.bubbleCooldown - dt);
    if (t.bubble) { t.bubble.ttl -= dt; if (t.bubble.ttl <= 0) t.bubble = null; }
    const turn = Math.abs(Math.atan2(Math.sin(heading - t.lastHeading), Math.cos(heading - t.lastHeading))) / Math.max(dt, 1e-6);
    t.lastHeading = heading;
    if (!riding(q)) return;
    t.turnCooldown = Math.max(0, t.turnCooldown - dt);
    if (t.rider === 'hurry') {
      t.tipClock += dt;
      while (t.tipClock >= HURRY_EVERY_SEC - EPS) { t.tipClock -= HURRY_EVERY_SEC; changeTip(q, -1); }
    } else if (t.rider === 'party') {
      if (Math.abs(speed) > PARTY_SPEED) {
        t.tipClock += dt;
        while (t.tipClock >= PARTY_EVERY_SEC - EPS) { t.tipClock -= PARTY_EVERY_SEC; changeTip(q, 1); }
      }
    } else {
      if (crashed) changeTip(q, -CRASH_TIP);
      if (turn > SHARP_TURN_RATE && Math.abs(speed) > SHARP_TURN_SPEED && t.turnCooldown === 0) { changeTip(q, -1); t.turnCooldown = 1; }
    }
  },
  result(q) {
    const t = q.taxi!;
    return { success: t.fares > 0, stars: taxiStars(t.fares), coins: t.fares, lines: [STRINGS.taxiLine(t.served, t.fares), STRINGS.taxiBestTip(t.bestTip)] };
  },
  hud(q) {
    const t = q.taxi!, drop = q.stops.find(s => s.role === 'dropoff' && s.status === 'active');
    return drop ? { task: STRINGS.taxiDropoff(drop.poi.name), badge: STRINGS.taxiBadge(t.fares, t.tip) } : { task: STRINGS.taxiPickup, badge: STRINGS.taxiBadge(t.fares) };
  },
};
