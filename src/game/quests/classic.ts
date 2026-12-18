import { createOrder, pickupTimeFor } from '../orders';
import { createRng } from '../rng';
import { scoreRun } from '../score';
import { STRINGS } from '../../strings';
import { chooseStart, dist, reachable, stopFor } from './common';
import type { QuestDef, QuestState } from './types';

/** The original run: one pickup, one dropoff. */
export const classic: QuestDef = {
  kind: 'classic',
  start(env, seed) {
    const rng = createRng(seed);
    const order = createOrder(env.map, rng, p => reachable(env, p), env.featured);
    const pickup = stopFor(env, order.pickup, 'pickup', 'pickup', 0, 'active')!;
    const dropoff = stopFor(env, order.dropoff, 'dropoff', 'dropoff', 0)!;
    const start = chooseStart(env, rng, pickup.target);
    const total = order.timeLimitSec + pickupTimeFor(dist(start, pickup.target));
    const quest: QuestState = {
      kind: 'classic', stops: [pickup, dropoff], timeLeftSec: total, totalTimeSec: total,
      over: false, seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: {},
    };
    return { quest, start };
  },
  onArrive(q, stop) {
    stop.status = 'done';
    if (stop.role === 'pickup') q.stops.find(s => s.role === 'dropoff')!.status = 'active';
    else q.over = 'complete';
    return {};
  },
  result(q, packageMood) {
    const delivered = q.over === 'complete';
    const score = scoreRun({ delivered, timeLeftSec: q.timeLeftSec, timeLimitSec: q.totalTimeSec, packageMood });
    const drop = q.stops.find(s => s.role === 'dropoff')!;
    return { success: delivered, stars: score.stars, coins: score.coins, lines: q.note ? [q.note] : [], factPoiId: delivered && drop.featured ? drop.poi.id : undefined };
  },
  hud(q) {
    const pickup = q.stops.find(s => s.role === 'pickup')!;
    const drop = q.stops.find(s => s.role === 'dropoff')!;
    return { task: pickup.status === 'active' ? STRINGS.pickupAt(pickup.poi.name) : STRINGS.deliverTo(drop.poi.name) };
  },
};

