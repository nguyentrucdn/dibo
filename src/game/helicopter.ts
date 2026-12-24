import type { Vec2 } from '../map/types';
import { deflecting, hitDecoy, noteStopped, type Abilities, type Decoy } from './abilities';
import type { Enemy } from './enemies';
import { pushFx, type Fx } from './fx';
import { HULL, hullAt, type Hull } from './hull';
import { NEW } from './newEnemies';

/** What a Helicopter is doing. `a`–`b`: the strip on the ground it will fire along (`dir`); it never moves once shown. */
export type Heli = {
  state: 'fly' | 'mark' | 'run' | 'hover'; leftSec: number;
  /** The way it points, and the clock of its swing round you. */
  heading: number; clock: number;
  a: Vec2; b: Vec2; dir: number;
  /** Its fire so far along the strip (m), time to the next burst, and whether Deflect or the decoy already took this run. */
  firedM: number; burstIn: number; blocked?: boolean; decoyHit?: boolean;
};
/** `lure`: the decoy, if it has fallen for it. `touch`: its fire reached you. */
export type HeliCtx = { me: Vec2; hull: Hull; lure: Decoy | null; ab?: Abilities; fx: Fx[]; touch(): void };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const off = (p: Vec2, a: number, m: number): Vec2 => ({ x: p.x + Math.cos(a) * m, y: p.y + Math.sin(a) * m });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const BURST_SEC = 0.07, TURN = 4;

/** It drops what it was doing (an EMP, or it was moved). */
export function calmHeli(e: Enemy): void { if (e.heli) e.heli.state = 'fly'; }

/** `dir`, turned if need be to cross your way (`facing`): in a street with houses on both sides, driving on gets you out. */
function across(dir: number, facing: number): number {
  const min = NEW.helicopter.crossRad, rel = wrap(dir - facing), side = rel < 0 ? -1 : 1;
  return facing + side * Math.max(min, Math.min(Math.PI - min, Math.abs(rel)));
}

/** One step: it swings round in front of you, marks a strip across your way, flies along it firing, then hovers. */
export function stepHelicopter(e: Enemy, dt: number, c: HeliCtx): void {
  const N = NEW.helicopter, target = c.lure?.pos ?? c.me, to = Math.atan2(target.y - e.pos.y, target.x - e.pos.x);
  const h = (e.heli ??= { state: 'fly', leftSec: 0, heading: to, clock: 0, a: { ...e.pos }, b: { ...e.pos }, dir: 0, firedM: 0, burstIn: 0 });
  const face = (a: number) => { h.heading += wrap(a - h.heading) * Math.min(1, dt * TURN); };
  if (h.state === 'fly') {
    h.clock += dt;
    const facing = c.lure?.heading ?? Math.atan2(c.hull.b.y - c.hull.a.y, c.hull.b.x - c.hull.a.x);
    const goal = off(target, facing + N.swingRad * Math.sin((h.clock / N.swingSec) * Math.PI * 2), N.keepM), m = dist(e.pos, goal);
    if (m > 0.05) e.pos = off(e.pos, Math.atan2(goal.y - e.pos.y, goal.x - e.pos.x), Math.min(m, N.speed * dt));
    face(to);
    const far = dist(e.pos, target);
    if (e.cd > 0 || far > N.rangeM) return;
    const dir = across(Math.atan2(target.y - e.pos.y, target.x - e.pos.x), facing);
    Object.assign(h, { state: 'mark', leftSec: N.markSec, dir, a: off(target, dir, -N.stripM / 2), b: off(target, dir, N.stripM / 2), firedM: 0, burstIn: 0, blocked: false, decoyHit: false });
    e.cd = N.everySec;
    return;
  }
  if (h.state !== 'run') {
    // While the strip shows, it lines itself up behind it.
    if (h.state === 'mark') { const start = off(h.a, h.dir, N.stripM / 2 - N.keepM), m = dist(e.pos, start); if (m > 0.05) e.pos = off(e.pos, Math.atan2(start.y - e.pos.y, start.x - e.pos.x), Math.min(m, N.runSpeed * dt)); }
    h.leftSec -= dt;
    face(h.state === 'mark' ? h.dir : to);
    if (h.leftSec > 0) return;
    h.state = h.state === 'mark' ? 'run' : 'fly';
    return;
  }
  // Along the strip, its fire a little in front of it.
  face(h.dir);
  const cos = Math.cos(h.dir), sin = Math.sin(h.dir), along = (p: Vec2) => (p.x - h.a.x) * cos + (p.y - h.a.y) * sin;
  const left = N.stripM - along(e.pos), from = h.firedM;
  e.pos = off(e.pos, h.dir, Math.min(Math.max(0, left), N.runSpeed * dt));
  h.firedM = Math.max(from, Math.min(N.stripM, along(e.pos) + N.aheadM));
  if (h.firedM > from) {
    const mid = off(h.a, h.dir, (from + h.firedM) / 2);
    h.burstIn -= dt;
    if (h.burstIn <= 0) { h.burstIn = BURST_SEC; pushFx(c.fx, { k: 'fire', kind: 'helicopter', pos: { ...mid }, dir: h.dir }); }
    const hits = (body: Hull) => {
      const parts = [body.a, { x: (body.a.x + body.b.x) / 2, y: (body.a.y + body.b.y) / 2 }, body.b];
      return parts.some(p => { const s = along(p); return s >= from - N.halfW - HULL.r && s <= h.firedM + HULL.r && Math.abs((p.y - h.a.y) * cos - (p.x - h.a.x) * sin) <= N.halfW + HULL.r; });
    };
    if (hits(c.hull)) {
      if (!deflecting(c.ab)) c.touch();
      else if (!h.blocked) { h.blocked = true; noteStopped(c.ab!, c.me); c.ab!.bounces.push({ pos: { ...c.me }, target: e.id }); }
    }
    const { decoy } = c.ab ?? {};
    if (decoy && !h.decoyHit && hits(hullAt(decoy.pos, decoy.heading))) { h.decoyHit = true; hitDecoy(c.ab!); }
  }
  if (left <= N.runSpeed * dt) { h.state = 'hover'; h.leftSec = N.hoverSec; }
}
