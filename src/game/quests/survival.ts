import type { Vec2 } from '../../map/types';
import { START_GRACE_SEC, addEnemy, newField, roadsideSpot, type EnemyField, type EnemyKind } from '../enemies';
import { createRng } from '../rng';
import { STRINGS } from '../../strings';
import { dist, takeRng } from './common';
import { nearestNode, roadGraph } from './roadGraph';
import { fmtTime } from './race';
import type { QuestDef } from './types';

/**
 * Survival: ride around the city and dodge the road shooters for as long as you can. Three hearts, one per hit.
 * Shooters keep arriving near you (and ones left far behind move up ahead), and nastier kinds join as time goes on.
 */
/** Bonus for a new best time in a city. */
export const SURVIVAL_BEST_COINS = 25;
export const SURVIVAL_HEARTS = 3, START_SHOOTERS = 5, SPAWN_EVERY_SEC = 10, MAX_SHOOTERS = 20;
const START_MIN_M = 70, START_MAX_M = 130, SPAWN_MIN_M = 80, SPAWN_MAX_M = 140, LEFT_BEHIND_M = 250, AHEAD_M = 110;
const ENDLESS_SEC = 1e6;
const SUCCESS_SEC = 60, STAR_SEC = [60, 120, 180] as const;

/** Which shooters can turn up after `sec` seconds. */
export const survivalKinds = (sec: number): EnemyKind[] =>
  (['turret', 'catapult', 'spinner', 'sniper', 'zapper'] as const).filter((_, i) => i < 2 || sec >= (i - 1) * 45);

const pick = <T>(xs: readonly T[], r: number) => xs[Math.floor(r * xs.length) % xs.length];

/** A new shooter near `at`, of a kind unlocked by now. */
function spawn(f: EnemyField, seed: number, at: Vec2, sec: number, map: Parameters<typeof roadsideSpot>[0], minM: number, maxM: number) {
  const rng = createRng(seed);
  const spot = roadsideSpot(map, rng, at, minM, maxM) ?? roadsideSpot(map, rng, at, 30, 300);
  if (spot) addEnemy(f, pick(survivalKinds(sec), rng()), spot);
}

export const survival: QuestDef = {
  kind: 'survival',
  noChaos: true,
  // Hits cost hearts, not seconds.
  noTimePenalties: true,
  start(env, seed) {
    const g = roadGraph(env.map), rng = createRng(seed);
    // Somewhere central, so there's city all around you.
    const near = { x: (rng() - 0.5) * 300, y: (rng() - 0.5) * 300 };
    const start = { ...g.nodes[nearestNode(g, near)] };
    const enemies = newField(seed ^ 0x6d2b79f5, START_GRACE_SEC);
    for (let i = 0; i < START_SHOOTERS * 10 && enemies.enemies.length < START_SHOOTERS; i++) {
      // Sparse maps: widen the ring rather than start with nobody to dodge.
      const spot = roadsideSpot(env.map, rng, start, START_MIN_M, START_MAX_M) ?? roadsideSpot(env.map, rng, start, 30, 300);
      if (spot) addEnemy(enemies, enemies.enemies.length % 2 ? 'catapult' : 'turret', spot);
    }
    return {
      quest: {
        kind: 'survival', stops: [], timeLeftSec: ENDLESS_SEC, totalTimeSec: ENDLESS_SEC, over: false, seed,
        counters: { hearts: SURVIVAL_HEARTS, sec: 0, spawnIn: SPAWN_EVERY_SEC, moveIn: 0 }, enemies,
      },
      start,
    };
  },
  onArrive() { return {}; },
  tick(q, dt, env, ctx) {
    const c = q.counters, f = q.enemies!;
    c.sec += dt;
    if (ctx.shot) {
      c.hearts -= 1;
      if (c.hearts <= 0) { q.over = 'defeated'; return; }
    }
    c.spawnIn -= dt;
    if (c.spawnIn <= 0) {
      c.spawnIn = SPAWN_EVERY_SEC;
      if (f.enemies.length < MAX_SHOOTERS) spawn(f, takeRng(q)() * 2 ** 31, ctx.pos, c.sec, env.map, SPAWN_MIN_M, SPAWN_MAX_M);
    }
    // Shooters you've left far behind move up ahead of you (checked twice a second: finding a spot scans the streets).
    c.moveIn = (c.moveIn ?? 0) - dt;
    if (c.moveIn > 0) return;
    c.moveIn = 0.5;
    for (const e of f.enemies) {
      if (dist(e.pos, ctx.pos) <= LEFT_BEHIND_M) continue;
      const rng = createRng(takeRng(q)() * 2 ** 31);
      const ahead = { x: ctx.pos.x + Math.cos(ctx.heading) * AHEAD_M, y: ctx.pos.y + Math.sin(ctx.heading) * AHEAD_M };
      const spot = roadsideSpot(env.map, rng, ahead, 0, 40) ?? roadsideSpot(env.map, rng, ctx.pos, SPAWN_MIN_M, SPAWN_MAX_M);
      if (spot) { e.pos = spot; e.aim = undefined; e.zap = undefined; e.burst = 0; }
    }
  },
  result(q) {
    const sec = q.counters.sec;
    const stars = (sec >= STAR_SEC[2] ? 3 : sec >= STAR_SEC[1] ? 2 : sec >= STAR_SEC[0] ? 1 : 0) as 0 | 1 | 2 | 3;
    return { success: sec >= SUCCESS_SEC, stars, coins: Math.floor(sec / 2), lines: [STRINGS.survivedFor(fmtTime(sec))] };
  },
  hud(q) {
    return { task: STRINGS.survivalTask, badge: '♥'.repeat(Math.max(0, q.counters.hearts)), timer: fmtTime(q.counters.sec) };
  },
};
