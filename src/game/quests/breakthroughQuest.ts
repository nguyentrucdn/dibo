import { STRINGS } from '../../strings';
import { breakMods, newCarry, startBreakthrough, stepBreakthrough } from '../breakthrough';
import { stepHeat, warm } from './heat';
import { fmtTime } from './race';
import type { QuestDef } from './types';

/** Breakthrough as a quest: one stage, from the start to the flag. The trip between stages lives in the save. */
const ENDLESS_SEC = 1e6;

export const breakthrough: QuestDef = {
  kind: 'breakthrough',
  noChaos: true,
  // Hits cost hearts, not seconds.
  noTimePenalties: true,
  start(env, seed) {
    const carry = env.carry ?? newCarry('taxi');
    const { state, field, start, flag } = startBreakthrough(env, seed, carry);
    return {
      quest: {
        kind: 'breakthrough', timeLeftSec: ENDLESS_SEC, totalTimeSec: ENDLESS_SEC, over: false, seed,
        stops: [{ id: 'flag', role: 'dropoff', poi: { id: 'flag', name: STRINGS.btFlag, kind: 'other', pos: { ...flag }, tags: {} }, target: { ...flag }, status: 'active', num: 0, featured: false }],
        counters: { sec: 0, startHearts: carry.hearts, startZaps: carry.zaps },
        breakthrough: state, enemies: field,
      },
      start,
    };
  },
  /** The Fortress guards the flag until it falls. */
  locked(q) { return q.enemies!.enemies.some(e => e.kind === 'fortress'); },
  onArrive(q, stop) { stop.status = 'done'; q.over = 'complete'; return {}; },
  stuck(q) { return q.breakthrough!.stuckSec > 0; },
  unstick(q) { q.breakthrough!.stuckSec = 0; },
  mods(q) { return breakMods(q.breakthrough!); },
  tick(q, dt, env, ctx) {
    q.counters.sec += dt;
    warm(q.enemies!, q.breakthrough!, stepHeat(q.breakthrough!.stage - 1, env.trueSize));
    const r = stepBreakthrough(q.breakthrough!, q.enemies!, dt, env, { pos: ctx.pos, heading: ctx.heading, speed: ctx.speed, fire: ctx.fire, shot: !!ctx.shot, abilities: q.abilities });
    if (r.dead) q.over = 'defeated';
  },
  result(q) {
    const b = q.breakthrough!, won = q.over === 'complete', lost = q.counters.startHearts - b.hearts;
    const stars = (won ? (lost <= 0 ? 3 : lost <= 1 ? 2 : 1) : 0) as 0 | 1 | 2 | 3;
    const zaps = b.zaps - q.counters.startZaps;
    return {
      success: won, stars, coins: won ? 30 + 10 * b.stage + 2 * zaps + b.bonus : 0,
      lines: [won ? STRINGS.btCleared(b.stage, fmtTime(q.counters.sec)) : STRINGS.btDown(b.stage), STRINGS.btZaps(zaps)],
    };
  },
  hud(q) {
    const b = q.breakthrough!;
    const badge = `${'♥'.repeat(Math.max(0, b.hearts))}${b.shield ? ` 🛡${b.shield}` : ''} · ⚡${b.weapon}${b.engine ? ` · 🚀${b.engine}` : ''}`;
    return { task: q.enemies!.enemies.some(e => e.kind === 'fortress') ? STRINGS.btFortress(b.stage) : STRINGS.btTask(b.stage), badge, timer: fmtTime(q.counters.sec) };
  },
};
