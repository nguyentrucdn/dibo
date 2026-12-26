import type { Vec2 } from '../../map/types';
import { START_GRACE_SEC, addEnemy, newField, roadsideSpot, type EnemyField } from '../enemies';
import {
  BANNER_SEC, arsenalMods, newArsenal, tierDef, topTier, upgradeAfter, type Arsenal,
} from '../arsenal';
import { SHOOTER_HP } from '../breakthrough';
import { pushFx } from '../fx';
import { roomForMonster } from '../monsterTricks';
import { calmHeli } from '../helicopter';
import { GIANTS, ROVERS, isBig, makeBoss, makeGiant, roverAt } from '../bosses';
import { goldenAt } from '../looks';
import { roomFor } from '../newEnemies';
import { createRng } from '../rng';
import { STRINGS } from '../../strings';
import { fightOn, flightDisc, leavings, monsterRng, pick, placeItem, streetSpot, streetSupplies } from './arsenalRun';
import { dist, takeRng } from './common';
import { survivalKinds, survivalMachines, survivalMonsters } from './survivalKinds';
import { heatOf } from './heat';
import { nearestNode, roadGraph, type RoadGraph } from './roadGraph';
import { MONSTERS } from '../battle/battle';
import { fmtTime } from './race';
import { SKY, roomInSky, skyKinds } from '../skyMonsters';
import type { MonsterKind, QuestDef, QuestEnv, QuestState } from './types';

export { survivalKinds, survivalMachines, survivalMonsters } from './survivalKinds';

/**
 * Survival: ride around the city and fight the road shooters for as long as you can. You start on a scooter; items
 * from destroyed shooters and the streets upgrade your gun, give missiles, bombs and boosts, and 🔧 crates move you up
 * to a car, an IFV and an MBT. Losing your last heart drops you back a vehicle; on the scooter, the run is over.
 * Shooters keep arriving near you (and ones left far behind move up ahead), and nastier kinds join as time goes on.
 */
/** Bonus coins for a new high score in a city. */
export const SURVIVAL_BEST_COINS = 25;
export const SURVIVAL_HEARTS = 3, START_SHOOTERS = 3, MAX_SHOOTERS = 20;
/** It gets harder gently: over the first four minutes, the time between arrivals shrinks; and see heat.ts. */
const EASE_SEC = 240;
const shrink = (from: number, to: number) => (sec: number) => from + (to - from) * Math.min(1, sec / EASE_SEC);
export const spawnEvery = shrink(16, 7), monsterEvery = shrink(14, 5);
/** Flight Survival's own, which its aircraft and SKY_RUSH_SEC then speed up. */
export const skySpawnEvery = shrink(16, 10), skyMonsterEvery = shrink(14, 8);
/** New kinds unlock at two thirds of the pace of Destroy the HQ, which shares the lists. */
export const unlockSec = (sec: number) => sec / 1.5;
/** Flight Survival: how much faster everything comes, by your aircraft: a fast one covers more ground, and can always get away. */
export const SKY_PACE = [1, 1.5, 2, 2.4];
/** And faster and faster the longer you last: twice as fast after this long, three times after twice as long, and so on. */
export const SKY_RUSH_SEC = 110;
const START_MIN_M = 70, START_MAX_M = 130, SPAWN_MIN_M = 80, SPAWN_MAX_M = 140, LEFT_BEHIND_M = 250, AHEAD_M = 110;
const ENDLESS_SEC = 1e6;
const SUCCESS_SEC = 60, STAR_SEC = [60, 120, 180] as const;
/** Upgrade crates land this far from you. */
const CRATE_MIN_M = 100, CRATE_MAX_M = 200;
/** Items (and the crate) this far away are forgotten, so a long run doesn't pile them up; a crate is then placed afresh nearby. */
const ITEM_FORGET_M = 300;
/** Each tier above the scooter adds this many to the shooter cap, and 1 hp to new shooters. */
const CAP_PER_TIER = 3;

/** At most this many monsters at once, and in the IFV and MBT. */
const MAX_MONSTERS = 6, MAX_MONSTERS_ARMOURED = 8;
/** How often a new monster in Flight Survival is one of the sky's own. */
const SKY_SHARE = 0.65;
/** Those are worth several street ones, so they come this much less often. */
const SKY_MONSTERS_EVERY = 1.5;

function spawnMonster(a: Arsenal, g: RoadGraph, at: Vec2, sec: number, hp = 0) {
  // In Flight Survival the sky's own come more and more often.
  const rng = monsterRng(a), street: MonsterKind[] = survivalMonsters(unlockSec(sec)), own: MonsterKind[] = a.sky ? skyKinds(sec) : [], room = (l: MonsterKind[]) => l.filter(k => roomForMonster(a.monsters, k, at) && roomInSky(a.monsters, k));
  const sky = room(own), kinds = sky.length && rng() < SKY_SHARE ? sky : room(street).length ? room(street) : sky;
  if (!kinds.length || a.monsters.length >= (a.tier >= 2 ? MAX_MONSTERS_ARMOURED : MAX_MONSTERS)) return;
  const kind = pick(kinds, rng()), pos = streetSpot(g, rng, at, at, SPAWN_MIN_M, SPAWN_MAX_M);
  if (!pos) return;
  for (let i = 0; i < (kind === 'wasp' ? SKY.wasp.swarm : 1); i++) {
    const id = a.nextId++;
    a.monsters.push({ id, kind, pos: { x: pos.x + i * 5, y: pos.y + (i % 2) * 5 }, hp: MONSTERS[kind].hp + hp, next: -1, awake: true, frozenSec: 0, ...(goldenAt(kind, id, pos) ? { golden: true as const } : {}) });
  }
}

/** A giant, then a boss (they take turns), by the clock; never while another big one is still about. */
function bigOnes(a: Arsenal, f: EnemyField, map: Parameters<typeof roadsideSpot>[0], at: Vec2, heading: number, sec: number) {
  if (f.enemies.some(isBig)) return;
  if (sec >= a.airshipAt) {
    a.airshipAt = Infinity; a.giantAt = Infinity; a.airships += 1;
    const e = addEnemy(f, roverAt(a.firstBoss + a.airships - 1, a.sky), { x: at.x + Math.cos(heading) * 90, y: at.y + Math.sin(heading) * 90 });
    makeBoss(e, a.airships); e.boss!.heading = heading + Math.PI;
    pushFx(a.fx, { k: 'bigIn', pos: { ...e.pos }, kind: e.kind });
  } else if (sec >= a.giantAt) {
    const rng = monsterRng(a), kind = pick(GIANTS, rng()), spot = roadsideSpot(map, rng, at, 60, 110) ?? roadsideSpot(map, rng, at, 30, 200);
    if (!spot) return;
    a.giantAt = Infinity;
    const e = addEnemy(f, kind, spot); e.hp = SHOOTER_HP[kind] + a.tier; makeGiant(e);
    pushFx(a.fx, { k: 'bigIn', pos: { ...e.pos }, kind });
  }
}

/** A new shooter near `at`, of a kind unlocked by now. */
function spawn(f: EnemyField, seed: number, at: Vec2, sec: number, map: Parameters<typeof roadsideSpot>[0], minM: number, maxM: number, a: Arsenal, hp = 0) {
  const rng = createRng(seed);
  const spot = roadsideSpot(map, rng, at, minM, maxM) ?? roadsideSpot(map, rng, at, 30, 300);
  if (spot) {
    // Its mines are for the streets: no use against someone who never lands.
    const all = survivalMachines(unlockSec(sec)).filter(k => !a.sky || k !== 'minelayer'), kind = pick(all, rng());
    const e = addEnemy(f, roomFor(f, kind, spot) ? kind : pick(survivalKinds(unlockSec(sec)), rng()), spot); e.hp = SHOOTER_HP[e.kind] + a.tier + hp;
  }
}

/** The score: time, everything destroyed, and extra for giants and Airships (by the coins they pay). */
export const SCORE = { perSec: 10, perKill: 50, perBonusCoin: 20 };
export const survivalScore = (q: QuestState): number =>
  Math.floor(q.counters.sec * SCORE.perSec) + SCORE.perKill * (q.arsenal?.kills ?? 0) + SCORE.perBonusCoin * (q.arsenal?.bonus ?? 0);
/** The task stays up this long, then the score takes its place. */
const TASK_SEC = 5;

/** A run near the middle of the city, with `shooters` to begin with. */
export function startSurvival(env: QuestEnv, seed: number, shooters: number): { quest: QuestState; start: Vec2 } {
  const g = roadGraph(env.map), rng = createRng(seed);
  // Somewhere central, so there's city all around you.
  const near = { x: (rng() - 0.5) * 300, y: (rng() - 0.5) * 300 };
  const start = { ...g.nodes[nearestNode(g, near)] };
  const enemies = newField(seed ^ 0x6d2b79f5, START_GRACE_SEC);
  for (let i = 0; i < shooters * 10 && enemies.enemies.length < shooters; i++) {
    // Sparse maps: widen the ring rather than start with nobody to dodge.
    const spot = roadsideSpot(env.map, rng, start, START_MIN_M, START_MAX_M) ?? roadsideSpot(env.map, rng, start, 30, 300);
    if (spot) { const e = addEnemy(enemies, enemies.enemies.length % 2 ? 'catapult' : 'turret', spot); e.hp = SHOOTER_HP[e.kind]; }
  }
  return {
    quest: {
      kind: 'survival', stops: [], timeLeftSec: ENDLESS_SEC, totalTimeSec: ENDLESS_SEC, over: false, seed,
      counters: { hearts: SURVIVAL_HEARTS, sec: 0, spawnIn: spawnEvery(0), moveIn: 0 }, enemies,
      arsenal: { ...newArsenal(seed ^ 0x2545f491), firstBoss: seed % ROVERS.length },
    },
    start,
  };
}

export const survival: QuestDef = {
  kind: 'survival',
  noChaos: true,
  // Hits cost hearts, not seconds.
  noTimePenalties: true,
  start: (env, seed) => startSurvival(env, seed, START_SHOOTERS),
  onArrive() { return {}; },
  stuck(q) { return q.arsenal!.stuckSec > 0; },
  unstick(q) { q.arsenal!.stuckSec = 0; },
  mods(q) { return arsenalMods(q.arsenal!); },
  tick(q, dt, env, ctx) {
    const c = q.counters, f = q.enemies!, a = q.arsenal!;
    c.sec += dt;
    // (Flight Survival has a pace of its own.)
    const heat = a.sky ? undefined : heatOf(c.sec, env.trueSize);
    if (heat) { f.heat = { fast: heat.fast, rate: heat.rate }; f.leads = heat.leads; a.chase = heat.chase; }
    if (!fightOn(q, dt, env, ctx)) return;
    if (c.high > 0 && !c.passed && survivalScore(q) > c.high) { c.passed = 1; a.banner = { text: STRINGS.newHighScore, sec: BANNER_SEC }; }
    flightDisc(a, env.map, ctx.pos);
    leavings(a, f, env.map, ctx.pos, c.sec);
    bigOnes(a, f, env.map, ctx.pos, ctx.heading, c.sec);
    // While one is about, everything else comes half as often.
    const pace = (f.enemies.some(isBig) ? dt / 2 : dt) * (a.sky ? SKY_PACE[a.tier] * (1 + c.sec / SKY_RUSH_SEC) : 1);
    c.spawnIn -= pace;
    if (c.spawnIn <= 0) {
      c.spawnIn = (a.sky ? skySpawnEvery : spawnEvery)(c.sec);
      if (f.enemies.length < MAX_SHOOTERS + CAP_PER_TIER * a.tier) spawn(f, takeRng(q)() * 2 ** 31, ctx.pos, c.sec, env.map, SPAWN_MIN_M, SPAWN_MAX_M, a, heat?.hp);
    }
    a.monsterIn -= pace;
    if (a.monsterIn <= 0) { a.monsterIn += a.sky ? skyMonsterEvery(c.sec) * SKY_MONSTERS_EVERY : monsterEvery(c.sec); spawnMonster(a, roadGraph(env.map), ctx.pos, c.sec, heat && Math.floor(heat.hp / 2)); }
    streetSupplies(a, dt, env.map, ctx.pos);
    // Shooters you've left far behind move up ahead of you (checked twice a second: finding a spot scans the streets).
    c.moveIn = (c.moveIn ?? 0) - dt;
    if (c.moveIn > 0) return;
    c.moveIn = 0.5;
    a.items = a.items.filter(it => dist(it.pos, ctx.pos) <= ITEM_FORGET_M);
    // A 🔧 crate once you've spent long enough at this tier (one at a time, none on the Gunship).
    if (a.tierSec >= upgradeAfter(a) && a.tier < topTier(a) && !a.items.some(it => it.kind === 'upgrade')) {
      placeItem(a, env.map, ctx.pos, 'upgrade', CRATE_MIN_M, CRATE_MAX_M);
    }
    const ahead = { x: ctx.pos.x + Math.cos(ctx.heading) * AHEAD_M, y: ctx.pos.y + Math.sin(ctx.heading) * AHEAD_M };
    for (const m of a.monsters) {
      if (m.hop || dist(m.pos, ctx.pos) <= LEFT_BEHIND_M) continue;
      const g = roadGraph(env.map), rng = monsterRng(a), spot = streetSpot(g, rng, ctx.pos, ahead, 0, 40) ?? streetSpot(g, rng, ctx.pos, ctx.pos, SPAWN_MIN_M, SPAWN_MAX_M);
      if (spot) { m.pos = spot; m.next = -1; m.fuse = undefined; m.cd = undefined; m.dig = undefined; m.brew = undefined; m.sky = undefined; m.trail = undefined; }
    }
    for (const e of f.enemies) {
      if (dist(e.pos, ctx.pos) <= LEFT_BEHIND_M) continue;
      const rng = createRng(takeRng(q)() * 2 ** 31);
      if (e.boss) { e.pos = { ...ahead }; continue; }
      const spot = roadsideSpot(env.map, rng, ahead, 0, 40) ?? roadsideSpot(env.map, rng, ctx.pos, SPAWN_MIN_M, SPAWN_MAX_M);
      if (spot && roomFor(f, e.kind, spot, e)) { e.pos = spot; e.aim = undefined; e.zap = undefined; e.burst = 0; e.ram = undefined; e.wind = undefined; calmHeli(e); e.lay = undefined; }
    }
  },
  result(q) {
    const sec = q.counters.sec;
    const stars = (sec >= STAR_SEC[2] ? 3 : sec >= STAR_SEC[1] ? 2 : sec >= STAR_SEC[0] ? 1 : 0) as 0 | 1 | 2 | 3;
    const kills = q.arsenal?.kills ?? 0;
    return { success: sec >= SUCCESS_SEC, stars, coins: Math.floor(sec / 2) + 2 * kills + (q.arsenal?.bonus ?? 0), lines: [STRINGS.survivalScore(survivalScore(q)), STRINGS.survivedFor(fmtTime(sec)), STRINGS.survivalKills(kills)] };
  },
  hud(q) {
    const hearts = '♥'.repeat(Math.max(0, q.counters.hearts));
    return { task: q.counters.sec < TASK_SEC ? STRINGS.survivalTask : STRINGS.scoreNow(survivalScore(q), q.counters.high ?? 0), badge: q.arsenal ? `${hearts} · ${tierDef(q.arsenal).name}` : hearts, timer: fmtTime(q.counters.sec) };
  },
};
