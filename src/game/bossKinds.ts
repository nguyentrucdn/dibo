import type { Vec2 } from '../map/types';
import type { Boss, BossCtx } from './bosses';
import type { Enemy, EnemyKind } from './enemies';
import { pushFx } from './fx';

/**
 * The later bosses (the Walker, the Mothership, the Driller) and what's special about each kind of headquarters. The
 * same rules as the first ones (bosses.ts): everything shows before it lands, and there is always a way out.
 */
export const HQ_KINDS = ['hq', 'hive', 'silo', 'carrier'] as const;
export type HqKind = (typeof HQ_KINDS)[number];
export const isHq = (k: string): k is HqKind => (HQ_KINDS as readonly string[]).includes(k);
/** Which one a raid of this level attacks: they take turns. */
export const hqAt = (level: number): HqKind => HQ_KINDS[(Math.max(1, level) - 1) % HQ_KINDS.length];
/** What stands round the core and has to go first. */
export const HQ_TOWERS: Record<HqKind, readonly EnemyKind[]> = {
  hq: ['turret', 'sniper', 'turret', 'zapper'],
  hive: ['eggSac', 'eggSac', 'eggSac', 'eggSac'],
  silo: ['siloHatch', 'siloHatch', 'siloHatch', 'siloHatch'],
  carrier: ['zapper', 'sniper', 'zapper', 'sniper'],
};

export const KIND = {
  hive: {
    // Rings of slime, each with a gap to one side of you and one opposite.
    ringEverySec: 3.8, pairSec: 1, shots: 30, gapRad: 0.62, gapOffRad: 0.5, speed: 13, slimeM: 75,
    /** A sac hatches this often, the core too once it's open (faster at the end); at most this many about, and one more pair for each friend. */
    sacSec: 9, coreSec: 8, lastSec: 5, most: 6, morePerFriend: 2, swellSec: 1.2, clearM: 14, harmlessSec: 1,
  },
  silo: {
    openSec: 3.5, shutSec: 2.5, hatchRangeM: 75, leadSec: 1.2,
    missileSec: 2, r: 6, everySec: 3.4, lastEverySec: 2.8, apartM: 14, line: 5, lineApartM: 11,
  },
  carrier: { heliEverySec: 10, helis: 2, heliHp: 4, airR: 11 },
  walker: {
    hp: 200, hpMore: 40, bodyM: 9, touchM: 6, keepM: 30, speed: 5, fastSpeed: 7.5,
    steps: 6, stepSec: 1.3, stepApartSec: 0.35, stepR: 4, leastSpeed: 6, everySec: 3.8, fastEverySec: 2.6,
    shots: 26, gapRad: 0.7, gapOffRad: 0.45, shockSpeed: 14, shockM: 70,
  },
  mothership: {
    hp: 200, hpMore: 40, bodyM: 12, keepM: 34, speed: 13, circleRad: 0.3,
    everySec: 4.2, fastEverySec: 4, spiral: 14, spiralGapSec: 0.17, spiralTurn: 0.23, arms: 3, moreArms: 4, sparkSpeed: 15, sparkM: 75, windSec: 0.8,
    cage: 9, cageM: 13, cageR: 4.3, cageSec: 1.6, cageLeadSec: 0.6, dronesEverySec: 13, drones: 2, droneHp: 4, droneM: 18,
  },
  driller: {
    hp: 140, hpMore: 30, bodyM: 8, touchM: 6.5, digSpeed: 17, underSec: 3, fastUnderSec: 2, riseSec: 1.5, riseR: 7, leadSec: 0.6, upSec: 7,
    shots: 24, gapRad: 0.7, gapOffRad: 0.45, rockSpeed: 14, rockM: 60, throwSec: 3, throwR: 3.4, throwLandSec: 1.4, throwApartM: 10, fakeM: 24,
  },
};

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y), aim = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x);
const off = (p: Vec2, a: number, m: number, side = 0): Vec2 => ({ x: p.x + Math.cos(a) * m - Math.sin(a) * side, y: p.y + Math.sin(a) * m + Math.cos(a) * side });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const mark = (b: Boss, to: Vec2, sec: number, r: number) => { b.marks.push({ to, leftSec: sec, ofSec: sec, r }); };
type Look = 'fire' | 'spark' | 'slime';

/** Shots all round, but for a gap `off` rad to one `side` of the way to you, and one opposite it. */
function ring(from: Vec2, to: Vec2, side: number, n: number, gapRad: number, offRad: number, c: BossCtx, speed: number, leftM: number, look: Look) {
  const gap = aim(from, to) + side * offRad;
  for (let i = 0; i < n; i++) {
    const a = gap + (i * Math.PI * 2) / n, d = Math.abs(wrap(a - gap));
    if (Math.min(d, Math.PI - d) >= gapRad / 2) c.spit(from, a, speed, leftM, look);
  }
}
/** Seconds of driving ahead of you. */
const lead = (p: Vec2, vel: Vec2, sec: number): Vec2 => ({ x: p.x + vel.x * sec, y: p.y + vel.y * sec });

/** One attack of the hive's core: a ring; two close together at the end (the second with the same way out). */
export function hiveAttack(e: Enemy, b: Boss, target: Vec2, c: BossCtx): void {
  if (b.cd > 0) return;
  const N = KIND.hive, last = b.phase === 3, k = last ? b.n >> 1 : b.n;
  ring(e.pos, target, k % 2 ? 1 : -1, N.shots, N.gapRad, N.gapOffRad, c, N.speed, N.slimeM, 'slime');
  b.cd = last && b.n % 2 === 0 ? N.pairSec : N.ringEverySec; b.n += 1;
  pushFx(c.fx, { k: 'spit', pos: { ...e.pos } });
}

/** The silo's missiles: three about where you're going, at the end by turns a line across your way. */
export function siloAttack(e: Enemy, b: Boss, target: Vec2, vel: Vec2, facing: number, c: BossCtx): void {
  if (b.cd > 0) return;
  const N = KIND.silo, last = b.phase === 3, mid = lead(target, vel, N.leadSec), line = last && b.n % 2 === 0;
  if (line) for (let i = 0; i < N.line; i++) mark(b, off(mid, facing, 0, (i - (N.line - 1) / 2) * N.lineApartM), N.missileSec, N.r);
  else { const side = b.n % 4 < 2 ? 1 : -1; mark(b, mid, N.missileSec, N.r); mark(b, off(mid, facing, N.apartM), N.missileSec, N.r); mark(b, off(mid, facing, 0, side * N.apartM), N.missileSec, N.r); }
  b.n += 1; b.cd = last ? N.lastEverySec : N.everySec;
  pushFx(c.fx, { k: 'launch', pos: { ...e.pos }, dir: aim(e.pos, target) });
}

/** A silo hatch: opens, launches as it shuts, waits. It can only be hurt while open. */
export const isShut = (e: Enemy): boolean => e.kind === 'siloHatch' && !(e.open && e.open > 0);
export function stepHatch(e: Enemy, dt: number, target: Vec2, launch: () => void): void {
  const N = KIND.silo;
  if (e.open && e.open > 0) {
    e.open -= dt;
    if (e.open <= 0) { e.open = undefined; e.cd = N.shutSec; if (dist(e.pos, target) <= N.hatchRangeM) launch(); }
  } else if ((e.cd -= dt) <= 0) e.open = N.openSec;
}

/** The Walker: over anything, to its distance from you; it stamps along your way, and later sends shock rings out. */
export function stepWalker(e: Enemy, b: Boss, dt: number, target: Vec2): void {
  const N = KIND.walker, m = dist(e.pos, target), to = aim(e.pos, target), go = m - N.keepM;
  b.heading += wrap(to - b.heading) * Math.min(1, dt * 1.6);
  if (Math.abs(go) > 3) { const st = Math.min(Math.abs(go), (b.phase === 3 ? N.fastSpeed : N.speed) * dt); e.pos = off(e.pos, to, Math.sign(go) * st); b.stride = (b.stride ?? 0) + st; }
}
export function walkerAttack(e: Enemy, b: Boss, target: Vec2, vel: Vec2, facing: number, c: BossCtx): void {
  if (b.cd > 0) return;
  const N = KIND.walker;
  if (b.phase > 1 && b.n % 2) { ring(e.pos, target, b.n % 4 === 1 ? 1 : -1, N.shots, N.gapRad, N.gapOffRad, c, N.shockSpeed, N.shockM, 'fire'); pushFx(c.fx, { k: 'crunch', pos: { ...e.pos } }); }
  else {
    const speed = Math.hypot(vel.x, vel.y), way = speed > 1 ? Math.atan2(vel.y, vel.x) : facing;
    for (let i = 0; i < N.steps; i++) { const sec = N.stepSec + i * N.stepApartSec; mark(b, off(target, way, Math.max(speed, N.leastSpeed) * sec, i % 2 ? 1.5 : -1.5), sec, N.stepR); }
  }
  b.n += 1; b.cd = b.phase === 3 ? N.fastEverySec : N.everySec;
}

/** The Mothership: round and round you. */
export function stepMothership(e: Enemy, b: Boss, dt: number, target: Vec2): void {
  const N = KIND.mothership, goal = off(target, aim(target, e.pos) + N.circleRad, N.keepM), m = dist(e.pos, goal);
  b.heading += dt * 0.5;
  if (m > 0.05) e.pos = off(e.pos, aim(e.pos, goal), Math.min(m, N.speed * dt));
}
export function mothershipAttack(e: Enemy, b: Boss, dt: number, target: Vec2, vel: Vec2, c: BossCtx): void {
  const N = KIND.mothership, last = b.phase === 3;
  if (b.spiral) {
    const s = b.spiral;
    s.inSec -= dt;
    if (s.inSec > 0) return;
    const arms = last ? N.moreArms : N.arms;
    for (let k = 0; k < arms; k++) c.spit(e.pos, s.dir + (k * Math.PI * 2) / arms, N.sparkSpeed, N.sparkM, 'spark');
    s.dir += s.turn * N.spiralTurn; s.inSec = N.spiralGapSec; s.left -= 1;
    if (s.left <= 0) { b.spiral = undefined; b.cd = last ? N.fastEverySec : N.everySec; }
    return;
  }
  if (b.cd === 0) {
    if (b.phase > 1 && b.n % 2) {
      const mid = lead(target, vel, N.cageLeadSec);
      for (let i = 0; i < N.cage; i++) mark(b, off(mid, (i / N.cage) * Math.PI * 2, N.cageM), N.cageSec, N.cageR);
      b.cd = last ? N.fastEverySec : N.everySec;
    } else b.spiral = { left: N.spiral, inSec: N.windSec, dir: aim(e.pos, target) + 0.5, turn: b.n % 4 ? -1 : 1 };
    b.n += 1;
  }
  if (last && b.cd2 === 0) {
    b.cd2 = N.dronesEverySec;
    if (c.count('spinner') < N.drones) for (let k = 0; k < 12; k++) { const at = off(target, b.heading + k * 0.5, N.droneM); if (k === 11 || !c.solid(at)) { c.send('spinner', at, N.droneHp); break; } }
  }
}

/** The Driller: under the ground after you, a marked spot, then up for a while, when it can be hurt. */
export function stepDriller(e: Enemy, b: Boss, dt: number, target: Vec2, vel: Vec2, c: BossCtx): void {
  const N = KIND.driller, last = b.phase === 3, d = (b.dig ??= { state: 'under', leftSec: N.underSec });
  d.leftSec -= dt;
  if (d.state !== 'up') e.locked = true;
  if (d.state === 'under') {
    const m = dist(e.pos, target); b.heading = aim(e.pos, target);
    if (m > 12) e.pos = off(e.pos, b.heading, Math.min(m - 12, N.digSpeed * dt));
    // It never waits below for ever: once near enough, and its time is up.
    if (d.leftSec > 0 || m > 40) return;
    const want = lead(target, vel, N.leadSec), to = c.solid(want) ? { ...target } : want;
    d.state = 'rise'; d.leftSec = N.riseSec; d.to = to; mark(b, { ...to }, N.riseSec, N.riseR);
    // At the end you can't tell where: two more, either side.
    if (last) for (const s of [-1, 1]) mark(b, off(to, b.heading, 0, s * N.fakeM), N.riseSec, N.riseR);
    return;
  }
  if (d.state === 'rise') {
    if (d.leftSec > 0) return;
    e.pos = { ...d.to! }; e.locked = undefined; b.dig = { state: 'up', leftSec: N.upSec }; b.n += 1; b.cd = N.throwSec;
    ring(e.pos, target, b.n % 2 ? 1 : -1, N.shots, N.gapRad, N.gapOffRad, c, N.rockSpeed, N.rockM, 'fire');
    pushFx(c.fx, { k: 'crunch', pos: { ...e.pos } });
    return;
  }
  b.heading += wrap(aim(e.pos, target) - b.heading) * Math.min(1, dt * 3);
  b.cd = Math.max(0, b.cd - dt);
  if (b.cd === 0 && d.leftSec > N.throwLandSec) {
    const mid = lead(target, vel, 1), a = aim(e.pos, mid);
    for (const s of [-1, 0, 1]) mark(b, off(mid, a, 0, s * N.throwApartM), N.throwLandSec, N.throwR);
    b.cd = N.throwSec;
  }
  if (d.leftSec <= 0) { b.dig = { state: 'under', leftSec: last ? N.fastUnderSec : N.underSec }; e.locked = true; pushFx(c.fx, { k: 'crunch', pos: { ...e.pos } }); }
}
