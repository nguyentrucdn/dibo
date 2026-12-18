import type { Poi, Vec2 } from '../../map/types';
import { batchTimeFor, FEATURED_SHARE, pickupTimeFor } from '../orders';
import { createRng, type Rng } from '../rng';
import { scoreRun } from '../score';
import { STRINGS } from '../../strings';
import { classic } from './classic';
import { chooseStart, dist, PICKUP_KINDS, reachable, stopFor } from './common';
import type { QuestDef, QuestEnv, QuestState, Stop } from './types';

const DROP_COIN = 10;
const TRIES_PER_STEP = 30;
/** Spacing rules, strictest first: [min metres from the pickup, min metres between drops]. */
const SPACING: [number, number][] = [[200, 100], [100, 50], [0, 0]];

/** Straight-line length of the nearest-neighbour tour from `from` through every point. */
export function nnTourLength(from: Vec2, pts: Vec2[]): number {
  let cur = from, total = 0;
  const left = pts.slice();
  while (left.length) {
    let bi = 0;
    for (let i = 1; i < left.length; i++) if (dist(cur, left[i]) < dist(cur, left[bi])) bi = i;
    total += dist(cur, left[bi]);
    cur = left.splice(bi, 1)[0];
  }
  return total;
}

function shuffled<T>(rng: Rng, xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Drops for this pickup under one spacing rule, or null. Each drop has the 25% featured chance. */
function pickDrops(env: QuestEnv, rng: Rng, pickup: Poi, pois: Poi[], count: number, [fromPickup, apart]: [number, number]): Poi[] | null {
  const chosen: Poi[] = [];
  const ok = (p: Poi) => p.id !== pickup.id && !chosen.some(c => c.id === p.id) &&
    dist(p.pos, pickup.pos) >= fromPickup && chosen.every(c => dist(c.pos, p.pos) >= apart);
  for (let i = 0; i < count; i++) {
    const featured = pois.filter(p => env.featured.has(p.id) && ok(p));
    const pool = featured.length && rng() < FEATURED_SHARE ? featured : pois.filter(ok);
    if (!pool.length) return null;
    chosen.push(pool[Math.floor(rng() * pool.length)]);
  }
  return chosen;
}

/** Batch run: one pickup, then 3 (4 from level 4) drops in any order. */
export const batch: QuestDef = {
  kind: 'batch',
  start(env, seed) {
    const rng = createRng(seed);
    const pois = env.map.pois.filter(p => reachable(env, p));
    const pickups = pois.filter(p => PICKUP_KINDS.has(p.kind));
    for (let count = env.level >= 4 ? 4 : 3; count >= 2; count--) {
      for (const rule of SPACING) {
        for (const pickupPoi of shuffled(rng, pickups).slice(0, TRIES_PER_STEP)) {
          const dropPois = pickDrops(env, rng, pickupPoi, pois, count, rule);
          if (!dropPois) continue;
          const pickup = stopFor(env, pickupPoi, 'pickup', 'pickup', 0, 'active')!;
          const drops = dropPois.map((p, i) => stopFor(env, p, 'dropoff', `drop${i + 1}`, i + 1)!);
          const start = chooseStart(env, rng, pickup.target);
          const total = pickupTimeFor(dist(start, pickup.target)) + batchTimeFor(nnTourLength(pickup.target, drops.map(s => s.target)));
          const quest: QuestState = {
            kind: 'batch', stops: [pickup, ...drops], timeLeftSec: total, totalTimeSec: total, over: false,
            seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: { drops: count, delivered: 0, coins: 0 },
          };
          return { quest, start };
        }
      }
    }
    // Not even two drops fit here: play the original run instead and say so on the results screen.
    const fallback = classic.start(env, seed);
    fallback.quest.note = STRINGS.batchFallback;
    return fallback;
  },
  onArrive(q, stop) {
    stop.status = 'done';
    if (stop.role === 'pickup') {
      for (const s of q.stops) if (s.role === 'dropoff') s.status = 'active';
      return {};
    }
    q.counters.delivered += 1;
    q.counters.coins += DROP_COIN;
    if (q.counters.delivered === q.counters.drops) q.over = 'complete';
    return {};
  },
  result(q, packageMood) {
    const all = q.over === 'complete';
    const score = scoreRun({ delivered: all, timeLeftSec: q.timeLeftSec, timeLimitSec: q.totalTimeSec, packageMood });
    const fact = dropsOf(q).find(s => s.status === 'done' && s.featured);
    return {
      success: all, stars: all ? score.stars : 0, coins: q.counters.coins + (all ? score.coins : 0),
      lines: [STRINGS.batchDelivered(q.counters.delivered, q.counters.drops)], factPoiId: fact?.poi.id,
    };
  },
  hud(q) {
    const pickup = q.stops.find(s => s.role === 'pickup')!;
    if (pickup.status === 'active') return { task: STRINGS.batchPickup(pickup.poi.name, q.counters.drops) };
    return { task: dropsOf(q).map(s => `${s.status === 'done' ? '✓' : '◻'} ${s.poi.name}`).join(' · ') };
  },
};

const dropsOf = (q: QuestState): Stop[] => q.stops.filter(s => s.role === 'dropoff').sort((a, b) => a.num - b.num);
