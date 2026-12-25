import { surfaceAt } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { SHOTS_AT, cooldownFor } from './battle/battle';
import { aloft, blast, damageShooter, streetCtx, tierDef, type ArsCtx, type Arsenal } from './arsenal';
import { MACHINE_R, anyAbove, bodyR, flies, highUp, inTheWay, isBig, isBuilding } from './bosses';
import type { Enemy, EnemyField } from './enemies';
import { pushFx } from './fx';
import { shootMine } from './minelayer';
import { isShut } from './bossKinds';
import { outOfReach } from './monsterTricks';
import type { QuestEnv } from './quests/types';
import { shootRocket } from './rockets';
import { clonks, hurtStreetMonster, type StreetMonster } from './streetMonsters';
import { MONSTERS, MONSTER_HIT_R } from './battle/battle';
import { calm } from './ufo';
import { WEAPON, type Power } from './weaponData';

/** Laser, Tesla, drones and black holes: one step, after the gun, missiles and bombs (arsenal.ts). */

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const MUZZLE_M = 3;
type Target = { pos: Vec2; e?: Enemy; m?: StreetMonster };

/** Where the two drones are: opposite each other, going round `at`. */
export function dronesAt(p: Power, at: Vec2): [Vec2, Vec2] {
  const t = p.sec * WEAPON.drones.turn, x = Math.cos(t) * WEAPON.drones.orbitM, y = Math.sin(t) * WEAPON.drones.orbitM;
  return [{ x: at.x + x, y: at.y + y }, { x: at.x - x, y: at.y - y }];
}

/** Damage a second of the gun you have (its extra shots count for a bit: they seldom all hit). */
const gunPower = (a: Arsenal) => {
  const t = tierDef(a);
  return (t.power * (1 + 0.35 * ((SHOTS_AT[a.gun] ?? 1) - 1))) / (cooldownFor(a.gun) * t.fireMul * (a.boosts.rapid > 0 ? 0.5 : 1));
};

export function stepWeapons(a: Arsenal, f: EnemyField, dt: number, env: QuestEnv, ctx: ArsCtx): void {
  const solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
  a.beam = 0;
  const p = a.power;
  if (p) {
    p.sec -= dt;
    if (p.sec <= 0) a.power = null;
    else if (p.kind === 'drones') drones(a, f, p, dt, ctx, solid);
    else if (ctx.fire) (p.kind === 'laser' ? laser : tesla)(a, f, ctx, solid);
  }
  holes(a, f, dt, ctx, solid);
}

/** A steady beam: everything it crosses is hurt a little, many times a second. */
function laser(a: Arsenal, f: EnemyField, ctx: ArsCtx, solid: (p: Vec2) => boolean) {
  const L = WEAPON.laser, dir = { x: Math.cos(ctx.heading), y: Math.sin(ctx.heading) }, above = aloft(a), over = anyAbove(f.enemies, ctx.pos);
  const tick = a.fireCd === 0, street = streetCtx(a, f, ctx), hit = new Set<Enemy | StreetMonster>();
  let roofs = false;
  for (let m = MUZZLE_M; m <= L.rangeM; m++) {
    const q = { x: ctx.pos.x + dir.x * m, y: ctx.pos.y + dir.y * m };
    // Over the roofs it can only reach what is up there, like your goo.
    if (!above && !roofs && solid(q)) { if (!over) break; roofs = true; }
    a.beam = m;
    const dome = f.enemies.find(e => e.locked && inTheWay(e) && dist(e.pos, q) <= bodyR(e));
    if (dome) { hit.add(dome); break; }
    if (!tick) continue;
    if (!roofs) { shootRocket(f, q); shootMine(f, q); }
    for (const e of f.enemies) if (!hit.has(e) && (!roofs || highUp(e)) && inTheWay(e) && dist(e.pos, q) <= bodyR(e) + L.halfW) hit.add(e);
    if (!roofs) for (const x of a.monsters) if (!hit.has(x) && !outOfReach(x) && dist(x.pos, q) <= MONSTER_HIT_R * MONSTERS[x.kind].size + L.halfW) hit.add(x);
  }
  if (!tick) return;
  const n = gunPower(a) * L.mul * L.tickSec;
  a.fireCd = L.tickSec;
  pushFx(a.fx, { k: 'beam', pos: { x: ctx.pos.x + dir.x * a.beam, y: ctx.pos.y + dir.y * a.beam }, dir: ctx.heading });
  hurt(a, f, [...hit].map(t => ('burst' in t ? { pos: t.pos, e: t } : { pos: t.pos, m: t })), () => n, street, dir);
}

/** Hurts them all at once (a kill may take others with it). */
function hurt(a: Arsenal, f: EnemyField, all: Target[], n: (i: number) => number, street: ReturnType<typeof streetCtx>, dir?: Vec2) {
  all.forEach(({ e, m }, i) => {
    if (e && f.enemies.includes(e)) damageShooter(a, f, e, n(i));
    else if (m && a.monsters.includes(m) && !(dir && clonks(a, m, dir))) hurtStreetMonster(a, m, n(i), street);
  });
}

/** Nothing solid between them. */
function open(p: Vec2, q: Vec2, solid: (p: Vec2) => boolean): boolean {
  const n = Math.ceil(dist(p, q) / 2);
  for (let i = 1; i < n; i++) if (solid({ x: p.x + ((q.x - p.x) * i) / n, y: p.y + ((q.y - p.y) * i) / n })) return false;
  return true;
}
/** The nearest you could hit from `p` within `maxM` that `ok`s. */
function nearest(a: Arsenal, f: EnemyField, p: Vec2, maxM: number, solid: (p: Vec2) => boolean, ok: (t: Target) => boolean = () => true): Target | null {
  const all: (Target & { m2: number })[] = [
    ...f.enemies.filter(inTheWay).map(e => ({ pos: e.pos, e, m2: dist(e.pos, p) - bodyR(e) + MACHINE_R })),
    ...a.monsters.filter(m => !outOfReach(m)).map(m => ({ pos: m.pos, m, m2: dist(m.pos, p) })),
  ].filter(t => t.m2 <= maxM && ok(t)).sort((x, y) => x.m2 - y.m2);
  return all.find(t => aloft(a) || (t.e && highUp(t.e)) || open(p, t.pos, solid)) ?? null;
}

/** How far the Tesla reaches (m) on the ride you have. */
export const teslaRange = (a: Parameters<typeof tierDef>[0]): number => (WEAPON.tesla.rangeM * tierDef(a).rangeM) / 60;
/** Lightning to the nearest in front, then from one to the next. */
function tesla(a: Arsenal, f: EnemyField, ctx: ArsCtx, solid: (p: Vec2) => boolean) {
  if (a.fireCd > 0) return;
  const T = WEAPON.tesla, tip = { x: ctx.pos.x + Math.cos(ctx.heading) * MUZZLE_M, y: ctx.pos.y + Math.sin(ctx.heading) * MUZZLE_M }, chain: Target[] = [];
  a.fireCd = T.everySec;
  const ahead = (t: Target) => { const d = Math.atan2(t.pos.y - ctx.pos.y, t.pos.x - ctx.pos.x) - ctx.heading; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) <= T.coneRad; };
  let t = nearest(a, f, ctx.pos, teslaRange(a), solid, ahead);
  while (t) {
    chain.push(t);
    if (chain.length > T.jumps) break;
    t = nearest(a, f, t.pos, T.jumpM, solid, x => !chain.some(y => (x.e ?? x.m) === (y.e ?? y.m)));
  }
  // Nobody there: it fizzles out in front of you.
  const pts = chain.length ? [tip, ...chain.map(c => ({ ...c.pos }))] : [tip, { x: tip.x + Math.cos(ctx.heading) * 7, y: tip.y + Math.sin(ctx.heading) * 7 }];
  pushFx(a.fx, { k: 'arc', pos: tip, pts, hit: chain.length > 0 });
  const n = gunPower(a) * T.mul * T.everySec;
  hurt(a, f, chain, i => n * T.fade ** i, streetCtx(a, f, ctx));
}

/** They take turns to shoot whoever is nearest you. */
function drones(a: Arsenal, f: EnemyField, p: Power, dt: number, ctx: ArsCtx, solid: (p: Vec2) => boolean) {
  const D = WEAPON.drones;
  p.cd = Math.max(0, p.cd - dt);
  if (p.cd > 0) return;
  const at = dronesAt(p, ctx.pos).map(from => ({ from, t: nearest(a, f, from, D.rangeM, solid) })).filter(x => x.t && (aloft(a) || !solid(x.from)));
  if (!at.length) return;
  p.cd = D.everySec;
  for (const { from, t } of at) {
    const ang = Math.atan2(t!.pos.y - from.y, t!.pos.x - from.x), dir = { x: Math.cos(ang), y: Math.sin(ang) };
    a.shots.push({ pos: { ...from }, dir, leftM: D.rangeM + 5, power: tierDef(a).power * D.power, big: false, flownM: 0 });
    pushFx(a.fx, { k: 'droneShot', pos: { ...from }, dir: ang });
  }
}

/** The middle of the biggest group in reach that's worth a black hole. */
function groupNear(a: Arsenal, f: EnemyField, p: Vec2, solid: (p: Vec2) => boolean): Vec2 | null {
  const H = WEAPON.holes, all = [
    ...f.enemies.filter(e => !e.locked && !e.idle && !isShut(e) && (aloft(a) || !flies(e))).map(e => ({ pos: e.pos, n: isBig(e) || isBuilding(e) ? 2 : 1 })),
    ...a.monsters.filter(m => !outOfReach(m) && !m.idle).map(m => ({ pos: m.pos, n: 1 })),
  ].filter(t => dist(t.pos, p) <= H.throwM + H.blastR);
  let best: Vec2 | null = null, most = H.group - 1;
  for (const t of all) {
    if (dist(t.pos, p) > H.throwM || (!aloft(a) && solid(t.pos))) continue;
    const n = all.reduce((s, x) => s + (dist(x.pos, t.pos) <= H.r ? x.n : 0), 0);
    if (n > most) { most = n; best = t.pos; }
  }
  return best && { ...best };
}

function holes(a: Arsenal, f: EnemyField, dt: number, ctx: ArsCtx, solid: (p: Vec2) => boolean) {
  const H = WEAPON.holes;
  a.holeCd = Math.max(0, a.holeCd - dt);
  const at = a.holes > 0 && a.holeCd === 0 ? groupNear(a, f, ctx.pos, solid) : null;
  if (at) {
    a.holes -= 1; a.holeCd = H.againSec;
    a.holeList.push({ from: { ...ctx.pos }, pos: at, flySec: H.flySec, sec: H.pullSec });
    pushFx(a.fx, { k: 'launch', pos: { ...ctx.pos }, dir: Math.atan2(at.y - ctx.pos.y, at.x - ctx.pos.x) });
  }
  a.holeList = a.holeList.filter(h => {
    if (h.flySec > 0) { h.flySec -= dt; if (h.flySec <= 0) pushFx(a.fx, { k: 'holeOpen', pos: { ...h.pos } }); return true; }
    h.sec -= dt;
    if (h.sec <= 0) { blast(a, f, h.pos, H.blastR, H.dmg, streetCtx(a, f, ctx)); return false; }
    /** A step closer, unless something solid is in the way. */
    const pull = (p: Vec2, over = false): Vec2 => {
      const m = dist(p, h.pos);
      if (m > H.r || m < 1.5) return p;
      const k = Math.min(m - 1, H.pull * dt) / m, q = { x: p.x + (h.pos.x - p.x) * k, y: p.y + (h.pos.y - p.y) * k };
      return !over && !solid(p) && solid(q) ? p : q;
    };
    for (const e of f.enemies) {
      if (isBig(e) || isBuilding(e) || flies(e) || e.locked || dist(e.pos, h.pos) > H.r) continue;
      e.pos = pull(e.pos, aloft(a));
      // It can't do anything meanwhile.
      calm(e);
    }
    for (const m of a.monsters) if (!outOfReach(m) && !m.hop && dist(m.pos, h.pos) <= H.r) { m.pos = pull(m.pos, m.wings || m.kind === 'bat'); m.next = -1; m.awake = true; m.stunSec = Math.max(m.stunSec ?? 0, 0.2); }
    for (const b of [...f.bullets, ...f.rockets]) b.pos = pull(b.pos, true);
    f.bullets = f.bullets.filter(b => dist(b.pos, h.pos) > H.eatM);
    f.rockets = f.rockets.filter(r => dist(r.pos, h.pos) > H.eatM);
    return true;
  });
}
