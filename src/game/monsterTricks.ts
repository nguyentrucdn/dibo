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
  const hurt = all.filter(m => !outOfReach(m) && !bugs.includes(m)).map(m => ({ m, n: damage * bugs.filter(b => dist(b.pos, m.pos) <= blastM).length })).filter(h => h.n > 0);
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

// ── The Mole and the Swamp witch ───────────────────────────────────────────────────────────────────────────────

/** Out of reach for now: a frog in the air, or a Mole under the ground. Nothing hits it and it touches no one. */
export const outOfReach = (m: Monster): boolean => !!m.hop || (m.kind === 'mole' && m.dig?.state !== 'up');

/** At most this many of a kind near any spot. */
const MONSTER_CAP: Partial<Record<Monster['kind'], number>> = { mole: 2, witch: 1 };
export function roomForMonster(all: readonly Monster[], kind: Monster['kind'], at: Vec2, except?: Monster): boolean {
  const cap = MONSTER_CAP[kind];
  return cap === undefined || all.filter(m => m !== except && m.kind === kind && dist(m.pos, at) <= 2 * NEW.nearM).length < cap;
}

/**
 * One step of a Mole: under the ground straight to `aim`, then the ground shakes, it bursts out (true, once) and sits
 * dazed. It only comes up where it's `open`, after 8 s at the latest. `castle`: it comes up a last time before that wall (`lured`: it's after a tank or the decoy, not on its way there).
 */
export function stepMole(m: Monster, dt: number, aim: Vec2, speed: number, open: (p: Vec2) => boolean, castle?: { pos: Vec2; r: number; lured: boolean }): boolean {
  const N = NEW.mole, d = (m.dig ??= { state: 'under', sec: 0 });
  d.sec += dt;
  if (d.state === 'up') { if (d.sec >= N.dazedSec) { d.state = 'under'; d.sec = 0; } return false; }
  if (d.state === 'rise') { if (d.sec < N.riseSec) return false; d.state = 'up'; d.sec = 0; return true; }
  const far = dist(m.pos, aim), st = Math.min(far, speed * dt), wall = castle ? dist(m.pos, castle.pos) - castle.r : Infinity;
  const last = !!castle && !d.last && ((far <= N.riseM && !castle.lured) || wall <= N.wallM);
  if (last ? open(m.pos) || wall <= N.wallM / 2 : open(m.pos) && ((d.sec >= N.minUnderSec && far <= N.riseM) || d.sec >= N.underSec)) { d.state = 'rise'; d.sec = 0; d.last ||= last; return false; }
  if (far > 1e-9) m.pos = { x: m.pos.x + ((aim.x - m.pos.x) / far) * st, y: m.pos.y + ((aim.y - m.pos.y) / far) * st };
  m.next = -1;
  return false;
}

/** An EMP has it: a Mole pops up dazed (unless there's a building over it), a Swamp witch's brew is spoilt. */
export function stunned(m: Monster, open: (p: Vec2) => boolean): void {
  m.brew = undefined;
  if (m.kind === 'mole' && m.dig?.state !== 'up' && open(m.pos)) m.dig = { ...m.dig, state: 'up', sec: 0 };
}

const NEVER_BACK: readonly Monster['kind'][] = ['king', 'splitter', 'mini', 'boomBug', 'witch'];
/** `m` has just popped: a Swamp witch close by starts to brew it back (each monster once at most). */
export function mourn(all: readonly (Monster & { awake?: boolean })[], m: Monster): void {
  if (m.back || m.golden || NEVER_BACK.includes(m.kind)) return;
  const w = all.find(x => x !== m && x.kind === 'witch' && x.awake !== false && !x.brew && !((x.stunSec ?? 0) > 0) && dist(x.pos, m.pos) <= NEW.witch.reachM);
  if (w) w.brew = { leftSec: NEW.witch.brewSec, kind: m.kind, pos: { ...m.pos }, skin: m.skin ?? lookOf(m.id).skin };
}
/** The brew bubbles on; the monster it brings back, once it's done. */
export function stepBrew(w: Monster, dt: number, nextId: () => number): Monster | null {
  const b = w.brew;
  if (!b || (b.leftSec -= dt) > 0) return null;
  w.brew = undefined;
  return { id: nextId(), kind: b.kind, pos: { ...b.pos }, hp: 1, next: -1, harmlessSec: NEW.witch.harmlessSec, skin: b.skin, back: true };
}
