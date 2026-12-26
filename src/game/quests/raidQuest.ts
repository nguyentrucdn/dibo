import { STRINGS } from '../../strings';
import { arsenalMods, newArsenal, tierDef } from '../arsenal';
import { START_GRACE_SEC, newField } from '../enemies';
import { RAID, newRaid, starTimes, stepRaid } from '../raid/raid';
import { fightOn, flightDisc, leavings, streetSupplies } from './arsenalRun';
import { raidStep, stepHeat, warm } from './heat';
import { fmtTime } from './race';
import type { QuestDef, QuestState } from './types';

/** Destroy the HQ, on your own: Survival's vehicles, guns, items and skills, with the raid's rules on top (raid/raid.ts). */
const ENDLESS_SEC = 1e6, ITEM_FORGET_M = 400;
const fallen = (q: QuestState) => q.raid!.sites.filter(s => s.down).length;

export const raid: QuestDef = {
  kind: 'raid',
  noChaos: true,
  noTimePenalties: true,
  start(env, seed) {
    const enemies = newField(seed ^ 0x6d2b79f5, START_GRACE_SEC), { raid, start } = newRaid(env, enemies, seed, env.raidLevel ?? 1), arsenal = newArsenal(seed ^ 0x2545f491);
    arsenal.missiles = RAID.missiles;
    return {
      start,
      quest: { kind: 'raid', stops: [], timeLeftSec: ENDLESS_SEC, totalTimeSec: ENDLESS_SEC, over: false, seed, counters: { hearts: arsenal.hearts, sec: 0 }, enemies, arsenal, raid },
    };
  },
  onArrive() { return {}; },
  stuck(q) { return q.arsenal!.stuckSec > 0; },
  unstick(q) { q.arsenal!.stuckSec = 0; },
  mods(q) { return arsenalMods(q.arsenal!); },
  tick(q, dt, env, ctx) {
    const c = q.counters, a = q.arsenal!, r = q.raid!, f = q.enemies!;
    c.sec += dt;
    warm(f, a, stepHeat(raidStep(r), env.trueSize));
    if (!fightOn(q, dt, env, ctx)) return;
    if (stepRaid(r, { field: f, street: a, players: [{ pos: ctx.pos, ars: a }] }, dt, env)) { q.over = 'complete'; return; }
    c.hearts = a.hearts;
    leavings(a, f, env.map, ctx.pos, c.sec);
    if (r.alert > 0) flightDisc(a, env.map, ctx.pos);
    streetSupplies(a, dt, env.map, ctx.pos);
    a.items = a.items.filter(it => Math.hypot(it.pos.x - ctx.pos.x, it.pos.y - ctx.pos.y) <= ITEM_FORGET_M);
  },
  result(q) {
    const { sec } = q.counters, a = q.arsenal!, won = q.over === 'complete', n = fallen(q);
    const [three, two] = starTimes(q.raid!.sites.length), stars = !won ? 0 : sec < three ? 3 : sec < two ? 2 : 1;
    return {
      success: won, stars, coins: RAID.coins * n + a.bonus + 2 * a.kills,
      lines: [won ? STRINGS.raidWon(fmtTime(sec)) : STRINGS.raidLost(n, q.raid!.sites.length), STRINGS.btZaps(a.kills)],
    };
  },
  hud(q) {
    const r = q.raid!, hearts = '♥'.repeat(Math.max(0, q.counters.hearts));
    return { task: r.hq.open ? STRINGS.raidHq : STRINGS.raidTask(fallen(q), r.sites.length), badge: [hearts, tierDef(q.arsenal!).name].filter(Boolean).join(' · '), timer: fmtTime(q.counters.sec) };
  },
};
