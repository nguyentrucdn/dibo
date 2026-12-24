import type { Vec2 } from '../../map/types';
import { START_GRACE_SEC, addEnemy, newField, roadsideSpot, type EnemyField, type EnemyKind } from '../enemies';
import {
  BANNER_SEC, MONSTER_EVERY_SEC, SKILL_EVERY_SEC, STREET_ITEM_SEC, TIERS, UPGRADE_AFTER_SEC, arsRnd, arsenalMods, crushTier, isGunship, damageShooter, hurtArsenal, killShooter, newArsenal, pickUp, rollItem,
  stepCombat, streetCtx, tickBoosts, tierDef, type Arsenal, type ArsItemKind,
} from '../arsenal';
import { ABILITY, SKILL_IDS, USES_PER_PICKUP, collectSkill, dashReaches, isSkill, dashTouch, dashing, stepBounces } from '../abilities';
import { PICKUP_R, SHOOTER_HP } from '../breakthrough';
import { distToHull, hullAt } from '../hull';
import { CRUSH_SPEED } from '../vehicles';
import { pushFx } from '../fx';
import { roomForMonster } from '../monsterTricks';
import { FLIGHT, stepFlight } from '../flight';
import { calmHeli } from '../helicopter';
import { AIRSHIP_AFTER_SEC, GIANTS, GIANT_AFTER_SEC, flies, isBig, makeBoss, makeGiant, takeGift } from '../bosses';
import { goldenAt } from '../looks';
import { roomFor, shieldOf } from '../newEnemies';
import { createRng } from '../rng';
import { STRINGS } from '../../strings';
import { dist, takeRng } from './common';
import { CHASE_REACH_M, flowFieldTo, nearestNode, roadGraph, type RoadGraph } from './roadGraph';
import { MONSTERS } from '../battle/battle';
import { stepStreetMonsters } from '../streetMonsters';
import { fmtTime } from './race';
import type { MonsterKind, QuestDef } from './types';

/**
 * Survival: ride around the city and fight the road shooters for as long as you can. You start on a scooter; items
 * from destroyed shooters and the streets upgrade your gun, give missiles, bombs and boosts, and 🔧 crates move you up
 * to a car, an IFV and an MBT. Losing your last heart drops you back a vehicle; on the scooter, the run is over.
 * Shooters keep arriving near you (and ones left far behind move up ahead), and nastier kinds join as time goes on.
 */
/** Bonus for a new best time in a city. */
export const SURVIVAL_BEST_COINS = 25;
export const SURVIVAL_HEARTS = 3, START_SHOOTERS = 5, SPAWN_EVERY_SEC = 10, MAX_SHOOTERS = 20;
const START_MIN_M = 70, START_MAX_M = 130, SPAWN_MIN_M = 80, SPAWN_MAX_M = 140, LEFT_BEHIND_M = 250, AHEAD_M = 110;
const ENDLESS_SEC = 1e6;
const SUCCESS_SEC = 60, STAR_SEC = [60, 120, 180] as const;
/** Street items land this far from you; upgrade crates a bit farther. Crushing: how close a shooter is to the hull. */
const ITEM_MIN_M = 80, ITEM_MAX_M = 200, CRATE_MIN_M = 100, CRATE_MAX_M = 200, CRUSH_REACH_M = 1.6;
const SKILL_MIN_M = 40, SKILL_MAX_M = 110;
/** Items (and the crate) this far away are forgotten, so a long run doesn't pile them up; a crate is then placed afresh nearby. */
const ITEM_FORGET_M = 300;
/** Each tier above the scooter adds this many to the shooter cap, and 1 hp to new shooters. */
const CAP_PER_TIER = 3;

/** Which shooters can turn up after `sec` seconds. */
export const survivalKinds = (sec: number): EnemyKind[] =>
  (['turret', 'catapult', 'spinner', 'sniper', 'zapper'] as const).filter((_, i) => i < 2 || sec >= (i - 1) * 45);

/** The same, plus the new machines, each from its own time. */
export const survivalMachines = (sec: number): EnemyKind[] =>
  [...survivalKinds(sec), ...([[60, 'rammer'], [90, 'minelayer'], [120, 'rocketTruck'], [150, 'helicopter'], [180, 'shieldTower']] as const).flatMap(([from, k]) => (sec >= from ? [k] : []))];

/** Which monsters can turn up after `sec` seconds: none at first, then easy ones, and so on. */
export const survivalMonsters = (sec: number): MonsterKind[] =>
  ([[45, 'slime', 'bat'], [90, 'frog', 'ghost'], [120, 'splitter'], [135, 'mole'], [150, 'zombie', 'spider'], [180, 'boomBug'], [210, 'witch'], [240, 'beetle'], [300, 'brute']] as [number, ...MonsterKind[]][])
    .flatMap(([from, ...kinds]) => (sec >= from ? kinds : []));
/** At most this many monsters at once, and in the IFV and MBT. */
const MAX_MONSTERS = 6, MAX_MONSTERS_ARMOURED = 8;

/** A street `minM`–`maxM` from `at` with a way to you, if there is one. */
function streetSpot(g: RoadGraph, rng: () => number, you: Vec2, at: Vec2, minM: number, maxM: number): Vec2 | null {
  const way = flowFieldTo(g, [nearestNode(g, you)], CHASE_REACH_M);
  const near = g.nodes.filter((n, i) => { const m = dist(n, at); return m >= minM && m <= maxM && way[i] <= CHASE_REACH_M; });
  return near.length ? { ...pick(near, rng()) } : null;
}

/** The monsters' own random numbers, so the machines come just as they did without them. */
const monsterRng = (a: Arsenal) => () => { a.monsterSeed = (Math.imul(a.monsterSeed, 1103515245) + 12345) >>> 0; return a.monsterSeed / 2 ** 32; };

function spawnMonster(a: Arsenal, g: RoadGraph, at: Vec2, sec: number) {
  const kinds = survivalMonsters(sec).filter(k => roomForMonster(a.monsters, k, at)), rng = monsterRng(a);
  if (!kinds.length || a.monsters.length >= (a.tier >= 2 ? MAX_MONSTERS_ARMOURED : MAX_MONSTERS)) return;
  const kind = pick(kinds, rng()), pos = streetSpot(g, rng, at, at, SPAWN_MIN_M, SPAWN_MAX_M);
  if (!pos) return;
  const id = a.nextId++;
  a.monsters.push({ id, kind, pos, hp: MONSTERS[kind].hp, next: -1, awake: true, frozenSec: 0, ...(goldenAt(kind, id, pos) ? { golden: true as const } : {}) });
}

/** A giant, then an Airship, by the clock; never while another big one is still about. */
function bigOnes(a: Arsenal, f: EnemyField, map: Parameters<typeof roadsideSpot>[0], at: Vec2, heading: number, sec: number) {
  if (f.enemies.some(isBig)) return;
  if (sec >= a.airshipAt) {
    a.airshipAt = Infinity; a.giantAt = Infinity; a.airships += 1;
    const e = addEnemy(f, 'airship', { x: at.x + Math.cos(heading) * 90, y: at.y + Math.sin(heading) * 90 });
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

/** What big ones left goes on the nearest street, and a fallen Airship starts the clock for the next ones. */
function placeFallen(a: Arsenal, g: RoadGraph, sec: number) {
  for (const x of a.fallen.splice(0)) {
    const at = g.nodes[nearestNode(g, x.pos)];
    for (let i = 0; i < x.items; i++) {
      const t = (i / x.items) * Math.PI * 2, best: ArsItemKind = a.tier < TIERS.length - 1 ? 'upgrade' : 'repair';
      a.items.push({ id: a.nextId++, kind: x.boss && i === 0 ? best : rollItem(arsRnd(a)), pos: { x: at.x + Math.cos(t) * 3.5, y: at.y + Math.sin(t) * 3.5 } });
    }
    if (x.boss) { a.giantAt = sec + GIANT_AFTER_SEC; a.airshipAt = sec + AIRSHIP_AFTER_SEC; }
  }
}

const pick = <T>(xs: readonly T[], r: number) => xs[Math.floor(r * xs.length) % xs.length];

/** A new shooter near `at`, of a kind unlocked by now. */
function spawn(f: EnemyField, seed: number, at: Vec2, sec: number, map: Parameters<typeof roadsideSpot>[0], minM: number, maxM: number, tier: number) {
  const rng = createRng(seed);
  const spot = roadsideSpot(map, rng, at, minM, maxM) ?? roadsideSpot(map, rng, at, 30, 300);
  if (spot) {
    const all = survivalMachines(sec), kind = pick(all, rng());
    const e = addEnemy(f, roomFor(f, kind, spot) ? kind : pick(survivalKinds(sec), rng()), spot); e.hp = SHOOTER_HP[e.kind] + tier;
  }
}

/** An item on a street `minM`–`maxM` from you (none if no street is in reach). */
function placeItem(a: Arsenal, map: Parameters<typeof roadsideSpot>[0], at: Vec2, kind: ArsItemKind, minM: number, maxM: number) {
  const spot = roadsideSpot(map, createRng(arsRnd(a) * 2 ** 31), at, minM, maxM);
  if (spot) a.items.push({ id: a.nextId++, kind, pos: spot });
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
      if (spot) { const e = addEnemy(enemies, enemies.enemies.length % 2 ? 'catapult' : 'turret', spot); e.hp = SHOOTER_HP[e.kind]; }
    }
    return {
      quest: {
        kind: 'survival', stops: [], timeLeftSec: ENDLESS_SEC, totalTimeSec: ENDLESS_SEC, over: false, seed,
        counters: { hearts: SURVIVAL_HEARTS, sec: 0, spawnIn: SPAWN_EVERY_SEC, moveIn: 0 }, enemies,
        arsenal: newArsenal(seed ^ 0x2545f491),
      },
      start,
    };
  },
  onArrive() { return {}; },
  stuck(q) { return q.arsenal!.stuckSec > 0; },
  unstick(q) { q.arsenal!.stuckSec = 0; },
  mods(q) { return arsenalMods(q.arsenal!); },
  tick(q, dt, env, ctx) {
    const c = q.counters, f = q.enemies!, a = q.arsenal!;
    c.sec += dt;
    if (ctx.shot) {
      const hit = hurtArsenal(a, ctx.pos);
      c.hearts = a.hearts;
      if (hit === 'dead') { q.over = 'defeated'; return; }
    }
    const you = { pos: ctx.pos, heading: ctx.heading, speed: ctx.speed, abilities: q.abilities, fire: ctx.fire, special: !!ctx.special, swap: !!ctx.swap };
    stepCombat(a, f, dt, env, you);
    stepStreetMonsters(a, dt, env, streetCtx(a, f, you));
    c.hearts = a.hearts;
    if (a.hearts <= 0) { q.over = 'defeated'; return; }
    // A dash hurts the shooters it runs into; shots Deflect sent back reach theirs.
    const ab = q.abilities;
    if (ab && dashing(ab)) {
      const hull = hullAt(ctx.pos, ctx.heading);
      for (const e of [...f.enemies]) if (dashReaches(e, hull) && dashTouch(ab, `e${e.id}`)) damageShooter(a, f, e, ABILITY.dash.damage);
    }
    if (ab) for (const e of stepBounces(ab, f, dt)) if (f.enemies.includes(e)) damageShooter(a, f, e, ABILITY.deflect.damage);
    // The MBT drives over shooters it touches at speed.
    if (crushTier(a) >= 1 && Math.abs(ctx.speed) > CRUSH_SPEED) {
      const hull = hullAt(ctx.pos, ctx.heading);
      for (const e of f.enemies.filter(x => distToHull(x.pos, hull) <= CRUSH_REACH_M && !isBig(x) && !flies(x) && !shieldOf(f, x))) killShooter(a, f, e);
    }
    a.items = a.items.filter(it => {
      if (dist(it.pos, ctx.pos) > PICKUP_R) return true;
      if (isSkill(it.kind)) {
        if (q.abilities) collectSkill(q.abilities, it.kind);
        a.skillIn = SKILL_EVERY_SEC;
        a.banner = { text: STRINGS.skillGot(it.kind, USES_PER_PICKUP), sec: BANNER_SEC };
      } else pickUp(a, it.kind);
      a.poofs.push({ pos: { ...it.pos }, ttl: 0.5 });
      pushFx(a.fx, { k: 'pickup', pos: { ...it.pos } });
      return false;
    });
    tickBoosts(a, dt);
    c.hearts = a.hearts;
    stepFlight(a.air, dt, isGunship(a), env.index, ctx.pos, a.fx);
    // Gliding down, nothing can hurt or hold you.
    if (a.air.glide) { f.invulnSec = Math.max(f.invulnSec, FLIGHT.safeSec); a.stuckSec = 0; }
    if (isGunship(a)) a.items = a.items.filter(it => it.kind !== 'fly');
    else if (!a.air.up && a.air.nextIn === 0 && !a.items.some(it => it.kind === 'fly')) placeItem(a, env.map, ctx.pos, 'fly', FLIGHT.discMinM, FLIGHT.discMaxM);
    placeFallen(a, roadGraph(env.map), c.sec);
    if (takeGift(f.enemies)) { const g = roadGraph(env.map); a.items.push({ id: a.nextId++, kind: 'repair', pos: { ...g.nodes[nearestNode(g, ctx.pos)] } }); }
    bigOnes(a, f, env.map, ctx.pos, ctx.heading, c.sec);
    // While one is about, everything else comes half as often.
    const pace = f.enemies.some(isBig) ? dt / 2 : dt;
    c.spawnIn -= pace;
    if (c.spawnIn <= 0) {
      c.spawnIn = SPAWN_EVERY_SEC;
      if (f.enemies.length < MAX_SHOOTERS + CAP_PER_TIER * a.tier) spawn(f, takeRng(q)() * 2 ** 31, ctx.pos, c.sec, env.map, SPAWN_MIN_M, SPAWN_MAX_M, a.tier);
    }
    a.monsterIn -= pace;
    if (a.monsterIn <= 0) { a.monsterIn += MONSTER_EVERY_SEC; spawnMonster(a, roadGraph(env.map), ctx.pos, c.sec); }
    a.streetIn -= dt;
    if (a.streetIn <= 0) { a.streetIn = STREET_ITEM_SEC; placeItem(a, env.map, ctx.pos, rollItem(arsRnd(a)), ITEM_MIN_M, ITEM_MAX_M); }
    // A skill disc near you, one at a time.
    a.skillIn -= dt;
    if (a.skillIn <= 0 && !a.items.some(it => isSkill(it.kind))) placeItem(a, env.map, ctx.pos, SKILL_IDS[Math.floor(arsRnd(a) * SKILL_IDS.length)], SKILL_MIN_M, SKILL_MAX_M);
    // Shooters you've left far behind move up ahead of you (checked twice a second: finding a spot scans the streets).
    c.moveIn = (c.moveIn ?? 0) - dt;
    if (c.moveIn > 0) return;
    c.moveIn = 0.5;
    a.items = a.items.filter(it => dist(it.pos, ctx.pos) <= ITEM_FORGET_M);
    // A 🔧 crate once you've spent long enough at this tier (one at a time, none on the Gunship).
    if (a.tierSec >= UPGRADE_AFTER_SEC && a.tier < TIERS.length - 1 && !a.items.some(it => it.kind === 'upgrade')) {
      placeItem(a, env.map, ctx.pos, 'upgrade', CRATE_MIN_M, CRATE_MAX_M);
    }
    const ahead = { x: ctx.pos.x + Math.cos(ctx.heading) * AHEAD_M, y: ctx.pos.y + Math.sin(ctx.heading) * AHEAD_M };
    for (const m of a.monsters) {
      if (m.hop || dist(m.pos, ctx.pos) <= LEFT_BEHIND_M) continue;
      const g = roadGraph(env.map), rng = monsterRng(a), spot = streetSpot(g, rng, ctx.pos, ahead, 0, 40) ?? streetSpot(g, rng, ctx.pos, ctx.pos, SPAWN_MIN_M, SPAWN_MAX_M);
      if (spot) { m.pos = spot; m.next = -1; m.fuse = undefined; m.cd = undefined; m.dig = undefined; m.brew = undefined; }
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
    return { success: sec >= SUCCESS_SEC, stars, coins: Math.floor(sec / 2) + 2 * kills + (q.arsenal?.bonus ?? 0), lines: [STRINGS.survivedFor(fmtTime(sec)), STRINGS.survivalKills(kills)] };
  },
  hud(q) {
    const hearts = '♥'.repeat(Math.max(0, q.counters.hearts));
    return { task: STRINGS.survivalTask, badge: q.arsenal ? `${hearts} · ${tierDef(q.arsenal).name}` : hearts, timer: fmtTime(q.counters.sec) };
  },
};
