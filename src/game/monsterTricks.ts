import type { Vec2 } from '../map/types';
import { lookOf } from './looks';
import { NEW } from './newEnemies';
import type { Monster } from './quests/types';

/**
 * What the Splitter, Boom bug and Beetle do, shared by the castle game, Breakthrough and Survival: pure rules on one
 * monster at a time. Each mode decides what it costs you.
 */
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** The small ones a popped Splitter leaves behind (none for any other monster). */
export function splitInto(m: Monster, nextId: () => number): Monster[] {
  if (m.kind !== 'splitter') return [];
  const n = NEW.splitter.into, r = NEW.mini.apartM / (2 * Math.sin(Math.PI / n));
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { id: nextId(), kind: 'mini' as const, pos: { x: m.pos.x + Math.cos(a) * r, y: m.pos.y + Math.sin(a) * r }, hp: NEW.mini.hp, next: -1, harmlessSec: NEW.mini.harmlessSec, skin: m.skin ?? lookOf(m.id).skin };
  });
}

/** A Boom bug near its target lights its fuse, which then burns whatever you do. True: it goes off now. */
export function stepFuse(m: Monster, dt: number, target: Vec2): boolean {
  if (m.kind !== 'boomBug') return false;
  if (m.fuse === undefined) { if (dist(m.pos, target) <= NEW.boomBug.lightM) m.fuse = NEW.boomBug.fuseSec; return false; }
  m.fuse = Math.max(0, m.fuse - dt);
  return m.fuse < 1e-6;
}

/**
 * `first` goes off, and any Boom bug a blast reaches goes off with it. `hurt`: everyone else in reach and what they
 * take, settled before anything is hurt, however tough they are. Machines never feel it.
 */
export function chainBlast<M extends Monster>(first: M, all: readonly M[]): { bugs: M[]; hurt: { m: M; n: number }[] } {
  const { blastM, damage } = NEW.boomBug, bugs = [first];
  for (let i = 0; i < bugs.length; i++) for (const m of all) if (m.kind === 'boomBug' && !bugs.includes(m) && dist(m.pos, bugs[i].pos) <= blastM) bugs.push(m);
  const hurt = all.filter(m => !m.hop && !bugs.includes(m)).map(m => ({ m, n: damage * bugs.filter(b => dist(b.pos, m.pos) <= blastM).length })).filter(h => h.n > 0);
  return { bugs, hurt };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A Beetle keeps its armour towards `target`, but it turns slowly. */
export function turnBeetle(m: Monster, target: Vec2, dt: number): void {
  if (m.kind !== 'beetle') return;
  const want = Math.atan2(target.y - m.pos.y, target.x - m.pos.x), most = NEW.beetle.turn * dt;
  if (m.face === undefined) { m.face = want; return; }
  m.face = wrap(m.face + Math.max(-most, Math.min(most, wrap(want - m.face))));
}

/** Whether a shot flying along `shotDir` hits a Beetle's armour. */
export function armourStops(m: Monster, shotDir: Vec2): boolean {
  if (m.kind !== 'beetle' || m.face === undefined) return false;
  return Math.abs(wrap(Math.atan2(-shotDir.y, -shotDir.x) - m.face)) <= NEW.beetle.armour / 2;
}
