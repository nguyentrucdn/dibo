import type { Vec2 } from '../map/types';
import type { Enemy, EnemyField } from './enemies';
import { pushFx } from './fx';
import { distToSeg } from './hull';
import { outOfReach } from './monsterTricks';
import { NEW } from './newEnemies';
import type { Monster } from './quests/types';
import { CHASE_REACH_M, nearestNode, stepOnRoads, type RoadGraph } from './quests/roadGraph';

/** A mine on the street: harmless until `armSec` runs out, gone when `leftSec` does. */
export type Mine = { id: number; pos: Vec2; armSec: number; leftSec: number };
/** What a Minelayer is doing: the street corner it's driving to, its plan, the way it points and its next mine. */
export type Lay = { next: number; goal: Vec2; planIn: number; dropIn: number; side: 1 | -1; dir: number; /** The side it goes to next while you stand still. */ swing: 1 | -1 };
export type LayCtx = { me: Vec2; /** The way you're going (rad). */ facing: number; roads: RoadGraph; solid: (p: Vec2) => boolean };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const PLAN_SEC = 2;

/** One step: it drives the streets to a place ahead of you, dropping a mine beside its way every few seconds. */
export function stepMinelayer(e: Enemy, f: EnemyField, dt: number, c: LayCtx): void {
  const N = NEW.minelayer, l = (e.lay ??= { next: -1, goal: { ...e.pos }, planIn: 0, dropIn: N.everySec / 2, side: 1, dir: 0, swing: 1 });
  l.planIn -= dt;
  if (l.planIn <= 0) {
    l.planIn = PLAN_SEC;
    const corner = (a: number) => nearestNode(c.roads, { x: c.me.x + Math.cos(a) * N.aheadM, y: c.me.y + Math.sin(a) * N.aheadM });
    let i = corner(c.facing);
    // Already there (you're standing still): to one side, then the other.
    if (i >= 0 && dist(e.pos, c.roads.nodes[i]) < 5) { l.swing = l.swing === 1 ? -1 : 1; i = corner(c.facing + l.swing * N.swingRad); }
    if (i >= 0) l.goal = { ...c.roads.nodes[i] };
  }
  const was = e.pos, walker = { pos: { ...e.pos }, next: l.next };
  stepOnRoads(c.roads, walker, l.goal, N.speed, dt, CHASE_REACH_M);
  e.pos = walker.pos; l.next = walker.next;
  const moved = dist(e.pos, was) > 1e-6;
  if (moved) l.dir = Math.atan2(e.pos.y - was.y, e.pos.x - was.x);
  l.dropIn = Math.max(0, l.dropIn - dt);
  if (l.dropIn > 0 || !moved || f.mines.length >= N.most || !drop(e, f, c, l)) return;
  l.dropIn = N.everySec; l.side = l.side === 1 ? -1 : 1;
}

/** Beside the middle of the street, which stays free: only where there's room, away from you and from the other mines. */
function drop(e: Enemy, f: EnemyField, c: LayCtx, l: Lay): boolean {
  const N = NEW.minelayer, at = (side: number) => ({ x: e.pos.x - Math.sin(l.dir) * side, y: e.pos.y + Math.cos(l.dir) * side });
  // On a street, and clear of the middle of that street and of the ones it meets, so there's always a way past.
  const g = c.roads, to = l.next, line = (i: number, k: number, p: Vec2) => distToSeg(p, g.nodes[i], g.nodes[k]);
  const from = to < 0 ? undefined : g.adj[to].map(x => x.to).find(k => line(to, k, e.pos) < 0.1);
  if (from === undefined) return false;
  const clear = (p: Vec2) => [to, from].every(i => g.adj[i].every(x => line(i, x.to, p) >= N.wayM));
  for (const side of [l.side, -l.side]) {
    const pos = at(side * N.sideM);
    if (!clear(pos) || c.solid(pos) || c.solid(at(0)) || c.solid(at(-side)) || dist(pos, c.me) < N.apartM || f.mines.some(m => dist(m.pos, pos) < N.minesApartM)) continue;
    f.mines.push({ id: f.nextId++, pos, armSec: N.armSec, leftSec: N.lifeSec });
    pushFx(f.fx, { k: 'mineDown', pos: { ...pos } });
    return true;
  }
  return false;
}

/** A mine goes off: the mode hurts the monsters round it (`takeBlasts`). */
function goOff(f: EnemyField, m: Mine) {
  f.mines = f.mines.filter(x => x !== m);
  f.mineBlasts.push({ ...m.pos });
  pushFx(f.fx, { k: 'blast', pos: { ...m.pos }, r: NEW.minelayer.blastM });
}

/** Mines arm, wear out, and go off under you (`gap`: how far a spot is from your body; `touch`: hurts, or not). */
export function stepMines(f: EnemyField, dt: number, dashing: boolean, gap: (p: Vec2) => number, touch: () => void): void {
  for (const m of [...f.mines]) {
    m.armSec = Math.max(0, m.armSec - dt); m.leftSec -= dt;
    if (m.leftSec <= 0) { f.mines = f.mines.filter(x => x !== m); continue; }
    if (m.armSec > 0 || dashing || gap(m.pos) > NEW.minelayer.touchM) continue;
    goOff(f, m); touch();
  }
}

/** Your shot at `p`, or a blast reaching `r` round it, sets off the mines there. True: it hit one. */
export function shootMine(f: EnemyField, p: Vec2, r = NEW.minelayer.shotM): boolean {
  const hit = f.mines.filter(m => dist(m.pos, p) <= r);
  for (const m of hit) goOff(f, m);
  return hit.length > 0;
}

/** Hurts the monsters round every mine that has just gone off. */
export function takeBlasts<M extends Monster>(f: EnemyField, monsters: () => readonly M[], hurt: (m: M, n: number) => void): void {
  for (const p of f.mineBlasts.splice(0)) for (const m of [...monsters()]) if (!outOfReach(m) && monsters().includes(m) && dist(m.pos, p) <= NEW.minelayer.blastM) hurt(m, NEW.minelayer.damage);
}
