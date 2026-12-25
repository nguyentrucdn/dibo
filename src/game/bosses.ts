import type { Vec2 } from '../map/types';
import { deflecting, hitDecoy, noteStopped, type Abilities } from './abilities';
import { KIND, hiveAttack, isHq, mothershipAttack, siloAttack, stepDriller, stepMothership, stepWalker, walkerAttack, type HqKind } from './bossKinds';
import type { Bullet, Enemy, EnemyKind } from './enemies';
import { pushFx, type Fx } from './fx';
import { across, distToHull, distToSeg, type Hull } from './hull';

/**
 * Giants (today's machines, bigger and stronger) and the two bosses, for Breakthrough and Survival. They are machines
 * like the others, so everything that hits a machine hits them; what's special about them is here, numbers included.
 */
export type BossKind = 'fortress' | 'airship' | 'walker' | 'mothership' | 'driller' | HqKind;
export const isBossKind = (k: string): k is BossKind => isHq(k) || ['fortress', 'airship', 'walker', 'mothership', 'driller'].includes(k);
/** A shell or bomb on its way down: it lands on `to` when `leftSec` (of `ofSec`) runs out. */
export type Mark = { to: Vec2; leftSec: number; ofSec: number; r: number };
export type Boss = {
  maxHp: number; phase: 1 | 2 | 3;
  /** No new attacks for this long: its arrival, and every change of phase. */
  calmSec: number;
  /** Seconds to the next attack, and to the next machines it sends. */
  cd: number; cd2: number;
  /** Attacks so far (they take turns). */
  n: number;
  marks: Mark[];
  /** The Fortress's beam: `dir` turns by `turn` once its warning is over. */
  beam?: { dir: number; turn: 1 | -1; warnSec: number; leftSec: number };
  /** It has just changed phase and left a repair for you (the mode puts it on the street by you). */
  gift?: boolean;
  /** The way it points (rad). */
  heading: number;
  /** The Walker: how far it has walked. The Mothership's spiral. The Driller: below, about to burst out at `to`, or up. */
  stride?: number;
  spiral?: { left: number; inSec: number; dir: number; turn: 1 | -1 };
  dig?: { state: 'under' | 'rise' | 'up'; leftSec: number; to?: Vec2 };
};

export const BIG = {
  giant: { size: 1.8, hpMul: 20, windSec: 0.8, fan: 5, fanStep: 0.16, sideM: 10, coins: 10, items: 2 },
  /** Armour: up to `perSec` damage a second counts in full, the rest only a quarter, so a fight lasts whatever your gun. */
  armour: { perSec: 8, over: 0.25 },
  boss: { calmSec: 1.5, coins: 40, items: 4, empSec: 1 },
  fortress: {
    hp: 150, hpMore: 30, bodyM: 12.5, touchM: 10,
    rowEverySec: 3.2, shellSec: 1.5, shellR: 4, rowHalfM: 24, shellStepM: 8, gapM: 10, rowApartM: 14, leadSec: 1.2,
    beamM: 45, beamWarnSec: 1.2, beamTurn: 0.4, beamLeadRad: 1.7, beamSec: 5.5, beamHalfW: 1.6, beamRestSec: 3,
    openMul: 2, openRowSec: 4.5, ramEverySec: 8, rammers: 2, rammerHp: 3,
  },
  /** Destroy the HQ's core (the rest as the Fortress): its dome, and how far out its four gun towers stand. */
  hq: { hp: 360, hpMore: 0, bodyM: 9, touchM: 7.5, domeM: 24, /** Its walls, once it can be hit. */ wallM: 16, towerM: 15, /** Its four towers fire together, so each takes its time. */ towerPace: 0.55, fastRowSec: 2.4, fastRestSec: 1.8 },
  airship: {
    hp: 200, hpMore: 40, bodyM: 11, keepM: 20, speed: 8, fastSpeed: 11,
    bombSec: 1.5, bombStepSec: 0.12, bombR: 4, bombApartM: 8.5, leadSec: 1, bombs: 5, moreBombs: 7,
    everySec: 3.5, slowEverySec: 5, fastEverySec: 2.6, dronesEverySec: 10, dronesAtOnce: 2, drones: 4, droneHp: 4, droneM: 16,
  },
};
/** A boss's own numbers (every headquarters has the first one's size and health). */
const own = (k: EnemyKind): { hp: number; hpMore: number; bodyM: number } => (isHq(k) ? BIG.hq : k === 'walker' || k === 'mothership' || k === 'driller' ? KIND[k] : BIG[k as 'fortress' | 'airship']);
/** This near its middle, you're touching it. */
export const touchOf = (k: EnemyKind): number => (isHq(k) ? BIG.hq.touchM : k === 'walker' || k === 'driller' ? KIND[k].touchM : BIG.fortress.touchM);
/** Machines that can come as giants. */
export const GIANTS: EnemyKind[] = ['turret', 'catapult', 'spinner', 'sniper'];
/** Your shots hit a machine anywhere on its drawing (13 m across; an outpost 18). */
export const MACHINE_R = 5.5;
const OUTPOST_R = 8.5;

/** In the air: your gun and missiles reach it, over the roofs too; bombs, a dash and tracks don't. */
export const flies = (e: Enemy): boolean => e.kind === 'airship' || e.kind === 'helicopter' || e.kind === 'mothership' || tookOff(e);
/** The Sky carrier, once it has left the ground. */
export const tookOff = (e: Enemy): boolean => e.kind === 'carrier' && e.boss?.phase === 3;
/** Goo flies on over a roof while one of those is this near you (m). */
const OVER_ROOFS_M = 80;
export const anyAbove = (enemies: readonly Enemy[], you: Vec2): boolean => enemies.some(e => highUp(e) && !e.idle && dist(e.pos, you) <= OVER_ROOFS_M);
/** Destroy the HQ's outposts, gun towers and core: nothing drives over them. */
export const isBuilding = (e: Enemy): boolean => e.site !== undefined || !!e.tower || (isHq(e.kind) && !tookOff(e));
/** Behind the headquarters' walls, or taller than the houses: like something in the air, your shots reach it over the roofs. */
export const highUp = (e: Enemy): boolean => flies(e) || !!e.tower || e.kind === 'walker' || (isHq(e.kind) && !e.idle);
/** Shots meet it: not the closed core, once the dome is down (they pass over to the towers), nor the Driller underground. */
export const inTheWay = (e: Enemy): boolean => !e.locked || (isHq(e.kind) && !!e.idle);
export const isBig = (e: Enemy): boolean => !!e.giant || !!e.boss;
/** How far from its middle your shots hit a machine (m). */
export const bodyR = (e: Enemy): number => (isHq(e.kind) ? (e.idle ? BIG.hq.domeM : tookOff(e) ? KIND.carrier.airR : BIG.hq.wallM) : e.boss ? own(e.kind).bodyM : e.site !== undefined ? OUTPOST_R : e.giant ? MACHINE_R * BIG.giant.size : MACHINE_R);
/** What `n` damage does to it (and uses up its armour's patience): the Fortress's open core takes double. */
export function damageTo(e: Enemy, n: number): number {
  if (!isBig(e) && !isBuilding(e)) return n;
  const full = Math.min(n, e.soft ?? BIG.armour.perSec);
  e.soft = (e.soft ?? BIG.armour.perSec) - full;
  return (full + (n - full) * BIG.armour.over) * ((e.kind === 'fortress' || isHq(e.kind)) && e.boss?.phase === 3 ? BIG.fortress.openMul : 1);
}
/** Its armour recovers. */
export const softenBig = (e: Enemy, dt: number): void => { if (e.soft !== undefined) e.soft = Math.min(BIG.armour.perSec, e.soft + BIG.armour.perSec * dt); };

/** Makes a machine (its ordinary health already set) a giant. */
export function makeGiant(e: Enemy): void { e.giant = true; e.hp = e.maxHp = (e.hp ?? 1) * BIG.giant.hpMul; }
/** Makes it the boss of its kind; `nth`: how many times you've met it, this one included. */
export function makeBoss(e: Enemy, nth: number): void {
  const N = own(e.kind);
  e.hp = N.hp + N.hpMore * (nth - 1);
  e.boss = { maxHp: e.hp, phase: 1, calmSec: BIG.boss.calmSec, cd: 0, cd2: 0, n: 0, marks: [], heading: 0 };
}
/** True once for each repair a boss has just left. */
export function takeGift(enemies: readonly Enemy[]): boolean {
  const e = enemies.find(x => x.boss?.gift);
  if (e) e.boss!.gift = false;
  return !!e;
}
/** What a giant or boss leaves you. */
export const spoils = (e: Enemy): { coins: number; items: number } => (isHq(e.kind) ? { coins: 60, items: 0 } : e.boss ? BIG.boss : BIG.giant);

/** Another player near a boss: its shells, beam and walls reach them too. */
export type Body = { me: Vec2; hull: Hull; ab?: Abilities; touch(): void };
export type BossCtx = {
  others?: readonly Body[];
  me: Vec2; vel: Vec2; hull: Hull; ab?: Abilities; fx: Fx[];
  solid: (p: Vec2) => boolean;
  /** Something touched you: hurts, unless you're dashing or Deflect takes it. */
  touch(): void;
  /** Machines of `kind` near you, and one more of them. */
  count(kind: EnemyKind): number;
  send(kind: EnemyKind, at: Vec2, hp: number): void;
  /** A shot of its own, on its way. */
  spit(from: Vec2, dir: number, speed: number, leftM: number, look: Bullet['look']): void;
};

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const off = (p: Vec2, a: number, m: number, side = 0): Vec2 => ({ x: p.x + Math.cos(a) * m - Math.sin(a) * side, y: p.y + Math.sin(a) * m + Math.cos(a) * side });
const phaseOf = (hp: number, max: number): 1 | 2 | 3 => (hp > (max * 2) / 3 ? 1 : hp > max / 3 ? 2 : 3);

/** The headquarters: behind its gun towers, then open, then burning. */
const hqPhase = (e: Enemy, b: Boss): 1 | 2 | 3 => (e.locked ? 1 : (e.hp ?? 0) > b.maxHp / 3 ? 2 : 3);

/** One step of a boss: what's falling lands, it changes phase, then it moves and attacks. */
export function stepBoss(e: Enemy, dt: number, rangeM: number, c: BossCtx): void {
  const b = e.boss!, now = isHq(e.kind) ? hqPhase(e, b) : phaseOf(e.hp ?? 0, b.maxHp), { ab } = c;
  if (now > b.phase) {
    b.phase = now; b.marks = []; b.beam = undefined; b.calmSec = BIG.boss.calmSec; b.cd = 0; b.cd2 = 1; b.gift = true;
    pushFx(c.fx, { k: 'bossPhase', pos: { ...e.pos } });
  }
  b.marks = b.marks.filter(m => {
    m.leftSec -= dt;
    if (m.leftSec > 0) return true;
    pushFx(c.fx, { k: 'land', pos: { ...m.to } });
    for (const x of [c, ...(c.others ?? [])]) if (distToHull(m.to, x.hull) <= m.r) {
      // Deflect sends it back to the boss, not to whoever is nearest.
      if (deflecting(x.ab)) { noteStopped(x.ab!, x.me); x.ab!.bounces.push({ pos: { ...m.to }, target: e.id }); } else x.touch();
    }
    if (ab?.decoy && dist(m.to, ab.decoy.pos) <= m.r) hitDecoy(ab);
    return false;
  });
  const lure = ab?.decoy && dist(e.pos, ab.decoy.pos) <= rangeM ? ab.decoy : null;
  const target = lure ? lure.pos : c.me, vel = lure ? { x: 0, y: 0 } : c.vel;
  const facing = lure ? lure.heading : Math.atan2(c.hull.b.y - c.hull.a.y, c.hull.b.x - c.hull.a.x);
  if (e.kind === 'airship' || tookOff(e)) fly(e, b, dt, target, facing);
  else if (e.kind === 'mothership') stepMothership(e, b, dt, target);
  else {
    if (e.kind === 'walker') stepWalker(e, b, dt, target);
    if (e.kind === 'driller') stepDriller(e, b, dt, target, vel, c);
    const touchM = touchOf(e.kind);
    if (!(e.kind === 'driller' && e.locked)) for (const x of [c, ...(c.others ?? [])]) if (distToHull(e.pos, x.hull) <= touchM) x.touch();
    if (e.kind === 'driller') return;
  }
  if (e.locked) return;
  if (b.calmSec > 0) { b.calmSec = Math.max(0, b.calmSec - dt); return; }
  if (dist(e.pos, target) > rangeM && !b.beam && !b.spiral) return;
  b.cd = Math.max(0, b.cd - dt); b.cd2 = Math.max(0, b.cd2 - dt);
  switch (e.kind) {
    case 'airship': airshipAttacks(e, b, target, vel, facing, c); break;
    case 'walker': walkerAttack(e, b, target, vel, facing, c); break;
    case 'mothership': mothershipAttack(e, b, dt, target, vel, c); break;
    case 'hive': hiveAttack(e, b, target, c); break;
    case 'silo': siloAttack(e, b, target, vel, facing, c); break;
    case 'carrier': if (tookOff(e)) airshipAttacks(e, b, target, vel, facing, c); else carrierAttacks(e, b, target, vel, c); break;
    default: fortressAttacks(e, b, dt, target, vel, c);
  }
}

/** To its place about 20 m in front of whoever it's after (over anything), so it's where your gun points. */
function fly(e: Enemy, b: Boss, dt: number, target: Vec2, facing: number) {
  const N = BIG.airship, goal = off(target, facing, N.keepM), m = dist(e.pos, goal), step = Math.min(m, (b.phase === 3 ? N.fastSpeed : N.speed) * dt);
  if (m < 0.05) return;
  const a = Math.atan2(goal.y - e.pos.y, goal.x - e.pos.x), turn = Math.atan2(Math.sin(a - b.heading), Math.cos(a - b.heading));
  if (m > 2) b.heading += turn * Math.min(1, dt * 2.5);
  e.pos = off(e.pos, a, step);
}

function airshipAttacks(e: Enemy, b: Boss, target: Vec2, vel: Vec2, facing: number, c: BossCtx) {
  const N = BIG.airship;
  if (b.cd === 0) {
    // A line through where you'll be, always across your way: driving on, or braking, gets you out.
    const n = b.phase === 3 ? N.moreBombs : N.bombs, mid = { x: target.x + vel.x * N.leadSec, y: target.y + vel.y * N.leadSec }, a = across(Math.atan2(target.y - e.pos.y, target.x - e.pos.x), facing);
    for (let i = 0; i < n; i++) { const sec = N.bombSec + i * N.bombStepSec; b.marks.push({ to: off(mid, a, (i - (n - 1) / 2) * N.bombApartM), leftSec: sec, ofSec: sec, r: N.bombR }); }
    b.n += 1; b.cd = b.phase === 3 ? N.fastEverySec : b.phase === 2 ? N.slowEverySec : N.everySec;
  }
  if (b.phase === 2 && b.cd2 === 0) {
    b.cd2 = N.dronesEverySec;
    for (let i = 0; i < N.dronesAtOnce && c.count('spinner') < N.drones; i++) {
      // On open ground round you, as near to either side as there is any.
      for (let k = 0; k < 12; k++) {
        const at = off(target, b.heading + Math.PI / 2 + i * Math.PI + k * 0.5, N.droneM);
        if (k < 11 && c.solid(at)) continue;
        c.send('spinner', at, N.droneHp); break;
      }
    }
  }
}

function fortressAttacks(e: Enemy, b: Boss, dt: number, target: Vec2, vel: Vec2, c: BossCtx) {
  const N = BIG.fortress, hq = e.kind === 'hq', last = b.phase === 3;
  if (b.beam) {
    const z = b.beam;
    if (z.warnSec > 0) { z.warnSec = Math.max(0, z.warnSec - dt); if (z.warnSec === 0) pushFx(c.fx, { k: 'zap', a: { ...e.pos }, b: off(e.pos, z.dir, N.beamM) }); return; }
    z.dir += z.turn * N.beamTurn * dt; z.leftSec -= dt;
    const tip = off(e.pos, z.dir, N.beamM);
    for (const x of [c, ...(c.others ?? [])]) if ([x.hull.a, x.me, x.hull.b].some(p => distToSeg(p, e.pos, tip) <= N.beamHalfW + x.hull.r)) x.touch();
    if (z.leftSec <= 0) { b.beam = undefined; b.cd = hq && last ? BIG.hq.fastRestSec : N.beamRestSec; }
    return;
  }
  if (b.cd === 0) {
    b.n += 1;
    // The headquarters takes its beam and its shells in turn.
    if ((hq ? b.n % 2 === 0 : b.phase === 2) && dist(e.pos, target) <= N.beamM + 8) {
      // It starts well to one side of you and comes round: time to drive out of its reach.
      const turn = (hq ? b.n / 2 : b.n) % 2 ? 1 : -1;
      b.beam = { dir: Math.atan2(target.y - e.pos.y, target.x - e.pos.x) - turn * N.beamLeadRad, turn, warnSec: N.beamWarnSec, leftSec: N.beamSec };
    } else { shellRows(e, b, target, vel, c); b.cd = !last ? N.rowEverySec : hq ? BIG.hq.fastRowSec : N.openRowSec; }
  }
  if ((hq || last) && b.cd2 === 0) {
    b.cd2 = N.ramEverySec;
    if (c.count('rammer') < N.rammers) c.send('rammer', off(e.pos, Math.atan2(target.y - e.pos.y, target.x - e.pos.x), BIG[e.kind as 'fortress' | 'hq'].bodyM + 2), N.rammerHp);
  }
}

/** The Sky carrier on its pad: rows of shells, and helicopters. */
function carrierAttacks(e: Enemy, b: Boss, target: Vec2, vel: Vec2, c: BossCtx) {
  const N = KIND.carrier;
  if (b.cd === 0) { b.n += 1; shellRows(e, b, target, vel, c); b.cd = BIG.fortress.rowEverySec; }
  if (b.cd2 === 0) { b.cd2 = N.heliEverySec; if (c.count('helicopter') < N.helis) c.send('helicopter', { ...e.pos }, N.heliHp); }
}

/** Two rows of shells across your way, one on you and one in front, each with a gap (on open ground if there is any). */
function shellRows(e: Enemy, b: Boss, target: Vec2, vel: Vec2, c: BossCtx) {
  const N = BIG.fortress, mid = { x: target.x + vel.x * N.leadSec, y: target.y + vel.y * N.leadSec }, a = Math.atan2(e.pos.y - mid.y, e.pos.x - mid.x);
  const gaps = [-12, 12, -6, 6, 0];
  for (let row = 0; row < 2; row++) {
    const order = gaps.map((_, i) => gaps[(i + b.n + row) % gaps.length]);
    const gap = order.find(g => !c.solid(off(mid, a, row * N.rowApartM, g))) ?? order[0];
    for (let s = -N.rowHalfM; s <= N.rowHalfM; s += N.shellStepM) {
      if (Math.abs(s - gap) < N.gapM / 2 + N.shellR) continue;
      b.marks.push({ to: off(mid, a, row * N.rowApartM, s), leftSec: N.shellSec, ofSec: N.shellSec, r: N.shellR });
    }
  }
}

/** Which big one a Breakthrough stage has. */
export const stageBig = (stage: number): 'giant' | 'fortress' | 'airship' | null =>
  (stage % 3 === 0 ? 'fortress' : stage % 3 === 2 && stage >= 5 ? 'airship' : stage >= 2 ? 'giant' : null);
/** How many times you've met that stage's boss, this one included. */
export const stageNth = (stage: number): number => (stage % 3 === 0 ? stage / 3 : Math.max(1, (stage - 2) / 3));
/** The bosses that come at you take turns: the `n`th (from 0) in Survival and Breakthrough, and in 3D (where nothing digs). */
export type Rover = 'airship' | 'walker' | 'driller' | 'mothership';
export const ROVERS: readonly Rover[] = ['airship', 'walker', 'driller', 'mothership'], SKY_ROVERS: readonly Rover[] = ['airship', 'mothership', 'walker'];
export const roverAt = (n: number, sky = false): Rover => { const l = sky ? SKY_ROVERS : ROVERS; return l[n % l.length]; };
/** Survival: the first giant and Airship, and how long after each Airship falls the next ones come. */
export const GIANT_AFTER_SEC = 90, AIRSHIP_AFTER_SEC = 180;
/** Survival's first ones leave you time to get a better ride. */
export const FIRST_GIANT_SEC = 150, FIRST_AIRSHIP_SEC = 300;
