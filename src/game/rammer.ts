import type { Vec2 } from '../map/types';
import type { Enemy } from './enemies';
import { NEW } from './newEnemies';
import { CHASE_REACH_M, stepOnRoads, type RoadGraph } from './quests/roadGraph';

/** `solid`: where buildings and water are. `target`: you, or the decoy it has fallen for. */
export type RamCtx = { target: Vec2; roads: RoadGraph; solid: (p: Vec2) => boolean; /** You're flying, so it flies straight at you. */ air?: boolean };

/** Whether nothing solid stands between two points (checked every 2 m). */
function clearLine(a: Vec2, b: Vec2, solid: (p: Vec2) => boolean): boolean {
  const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / 2);
  for (let i = 1; i < n; i++) if (solid({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}

/** Out of puff for a while (a finished charge, a wall, a hit), pushed back from `pushFrom` if Deflect threw it. */
export function stallRammer(e: Enemy, pushFrom?: Vec2): void {
  if (pushFrom) {
    const d = Math.hypot(e.pos.x - pushFrom.x, e.pos.y - pushFrom.y) || 1;
    e.pos = { x: e.pos.x + ((e.pos.x - pushFrom.x) / d) * NEW.rammer.pushM, y: e.pos.y + ((e.pos.y - pushFrom.y) / d) * NEW.rammer.pushM };
  }
  e.ram = { state: 'stall', leftSec: NEW.rammer.stallSec, dir: e.ram?.dir ?? 0, leftM: 0, next: -1, ...(e.ram?.flew ? { flew: true } : {}) };
}

/**
 * One step of a Rammer: it drives the streets to you, revs (its direction locked, so the path painted on the road never
 * lies), charges straight ahead, then stalls. True if a wall just stopped it.
 */
export function stepRammer(e: Enemy, dt: number, c: RamCtx): boolean {
  const N = NEW.rammer, r = (e.ram ??= { state: 'drive', leftSec: 0, dir: 0, leftM: 0, next: -1 });
  const dx = c.target.x - e.pos.x, dy = c.target.y - e.pos.y;
  if (r.state === 'drive') {
    if (Math.hypot(dx, dy) <= N.revAtM && clearLine(e.pos, c.target, c.solid)) { r.state = 'rev'; r.leftSec = N.revSec; r.dir = Math.atan2(dy, dx); return false; }
    if (c.air) {
      const m = Math.hypot(dx, dy) || 1, st = Math.min(m, N.speed * dt);
      e.pos = { x: e.pos.x + (dx / m) * st, y: e.pos.y + (dy / m) * st }; r.dir = Math.atan2(dy, dx); r.next = -1; r.flew = true;
      return false;
    }
    const was = e.pos, walker = { pos: { ...e.pos }, next: r.next };
    stepOnRoads(c.roads, walker, c.target, N.speed, dt, CHASE_REACH_M);
    e.pos = walker.pos; r.next = walker.next;
    if (Math.hypot(e.pos.x - was.x, e.pos.y - was.y) > 1e-6) r.dir = Math.atan2(e.pos.y - was.y, e.pos.x - was.x);
    return false;
  }
  if (r.state !== 'charge') {
    r.leftSec -= dt;
    if (r.leftSec > 0) return false;
    if (r.state === 'rev') { r.state = 'charge'; r.leftM = N.chargeM; } else { r.state = 'drive'; r.next = -1; }
    return false;
  }
  // In steps of at most 1 m, so it can't jump through a wall.
  let travel = Math.min(N.chargeSpeed * dt, r.leftM);
  r.leftM -= travel;
  while (travel > 0) {
    const st = Math.min(1, travel), p = { x: e.pos.x + Math.cos(r.dir) * st, y: e.pos.y + Math.sin(r.dir) * st };
    if (c.solid(p)) { stallRammer(e); return true; }
    e.pos = p; travel -= st;
  }
  if (r.leftM <= 0) stallRammer(e);
  return false;
}
