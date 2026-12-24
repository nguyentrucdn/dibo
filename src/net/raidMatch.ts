import { BALL } from '../game/arsenal';
import type { BShot } from '../game/breakthrough';
import { newField } from '../game/enemies';
import type { Fx } from '../game/fx';
import type { QuestEnv } from '../game/quests/types';
import { dropPlayer, newParty, partyResults, stepParty, takePartyFx, type PartyInput, type PartyResults, type RaidParty } from '../game/raid/party';
import { INTERP_DELAY_MS, SNAPSHOT_EVERY_SEC, SNAP_JUMP_M } from './match';
import { MAX_MSG_BYTES, wireBytes, type Msg, type StartMsg } from './protocol';
import { fxFor, packRaid, unpackRaid, viewRaid, type RaidSnap, type RaidView } from './raidSnap';

/** The players of a raid, in the same order on every device. */
export const raidTeam = (start: StartMsg, names: Record<string, string>) => Object.keys(start.roles).map(id => ({ id, name: names[id] ?? id }));

/** The host's side: runs the raid with everyone's inputs, and says when to send a snapshot. */
export class RaidHost {
  readonly party: RaidParty;
  private acc = 0;
  private inputs: Record<string, PartyInput | undefined> = {};
  private unsent: [string, Fx][] = [];
  private finished = false;

  constructor(private env: QuestEnv, start: StartMsg, private me: string, names: Record<string, string> = {}) {
    this.party = newParty(env, start.seed, raidTeam(start, names), start.level ?? 1);
  }

  /** Two messages can come between two steps: a press in either counts. */
  hear(id: string, i: PartyInput): void {
    const was = this.inputs[id];
    if (![i.pos.x, i.pos.y, i.heading, i.speed].every(Number.isFinite)) return;
    this.inputs[id] = was ? { ...i, dash: i.dash || was.dash, skill: i.skill || was.skill, special: i.special || was.special, swap: i.swap || was.swap } : i;
  }

  drop(id: string): void { dropPlayer(this.party, id); this.inputs[id] = undefined; }

  /** `fx`: what happened, for the host's own screen. */
  step(dt: number, mine: PartyInput): { view: RaidView; fx: Fx[]; send?: RaidSnap; over?: PartyResults } {
    if (this.finished) return { view: viewRaid(this.party), fx: [] };
    stepParty(this.party, dt, this.env, { ...this.inputs, [this.me]: mine });
    this.inputs = {};   // (they carry on as they were until they're heard from again; a press counts once)
    const fx = takePartyFx(this.party), out: ReturnType<RaidHost['step']> = { view: viewRaid(this.party), fx: fxFor(this.me, fx) };
    this.unsent.push(...fx);
    this.acc += dt;
    const done = this.party.over !== false;
    if (this.acc >= SNAPSHOT_EVERY_SEC - 1e-9 || done) { this.acc = Math.max(0, this.acc - SNAPSHOT_EVERY_SEC); out.send = packed(this.party, this.unsent); this.unsent = []; }
    if (done) { this.finished = true; out.over = partyResults(this.party); }
    return out;
  }
}

/** A snapshot that fits one message: with too much going on, what's far away and short-lived goes first. */
export function packed(p: RaidParty, fx: [string, Fx][]): RaidSnap {
  let s = packRaid(p, fx);
  for (let share = 0.8; share > 0.1 && wireBytes({ t: 'raidSnap', s } as Msg) >= MAX_MSG_BYTES; share *= 0.75) s = packRaid(p, fx, share);
  return s;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
type At = { pos: { x: number; y: number } };
/** Between two snapshots (someone put somewhere else doesn't slide there). */
const between = <T extends At>(from: T | undefined, to: T, t: number): T => {
  if (!from || Math.hypot(to.pos.x - from.pos.x, to.pos.y - from.pos.y) > SNAP_JUMP_M) return to;
  return { ...to, pos: { x: lerp(from.pos.x, to.pos.x, t), y: lerp(from.pos.y, to.pos.y, t) } };
};
/** `sec` later, along its way (or earlier: what has only just been fired waits at its start). */
const along = <T extends At>(x: T, v: { x: number; y: number }, sec: number): T => ({ ...x, pos: { x: x.pos.x + v.x * sec, y: x.pos.y + v.y * sec } });
const GOO_SPEED = 40, MISSILE_SPEED = 50;
const shotVel = (x: BShot) => { const v = x.ball ? BALL.speed : GOO_SPEED; return { x: x.dir.x * v, y: x.dir.y * v }; };
const KEEP = 12;
/** After this long (a hidden tab), what happened isn't shown any more. */
const STALE_MS = 1000;

/** A guest's side: keeps recent snapshots and shows the raid a moment in the past, so that it moves smoothly. */
export class RaidGuest {
  private snaps: { at: number; v: RaidView }[] = [];
  private fx: { at: number; list: Fx[] }[] = [];
  constructor(private me: string) {}

  push(s: RaidSnap, atMs: number): void {
    this.snaps.push({ at: atMs, v: unpackRaid(s) });
    if (this.snaps.length > KEEP) this.snaps.shift();
    const list = fxFor(this.me, s.fx);
    if (list.length) this.fx.push({ at: atMs, list });
  }
  get got(): boolean { return this.snaps.length > 0; }
  /** Nothing left to show of what has come in. */
  shown(nowMs: number): boolean { return !this.fx.length && nowMs - INTERP_DELAY_MS >= (this.snaps[this.snaps.length - 1]?.at ?? 0); }

  /** What has happened by now (each thing once). */
  takeFx(nowMs: number): Fx[] {
    const out: Fx[] = [];
    while (this.fx.length && this.fx[0].at <= nowMs - INTERP_DELAY_MS) { const x = this.fx.shift()!; if (x.at > nowMs - STALE_MS) out.push(...x.list); }
    return out;
  }

  view(nowMs: number): RaidView {
    const snaps = this.snaps, latest = snaps[snaps.length - 1], target = nowMs - INTERP_DELAY_MS;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].at > target) i--;
    const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)], t = b === a ? 0 : Math.max(0, Math.min(1, (target - a.at) / (b.at - a.at || 1)));
    // Shots carry on by themselves; when nothing new comes in they stop after a moment.
    const sec = Math.max(0, Math.min(0.25, (target - a.at) / 1000)), A = a.v, B = b.v;
    const byId = <T extends { id: unknown }>(xs: T[]) => new Map(xs.map(x => [x.id, x])), en = byId(A.field.enemies), mo = byId(A.monsters), pl = byId(A.players), rk = byId(A.field.rockets), me = latest.v.players.find(p => p.id === this.me);
    return {
      ...B, sec: A.sec + sec, alert: latest.v.alert, down: latest.v.down, open: latest.v.open,
      field: {
        ...newField(1),
        enemies: B.field.enemies.map(e => between(en.get(e.id), e, t)),
        bullets: A.field.bullets.map(x => along(x, x.vel, sec)),
        melons: A.field.melons.map(m => ({ ...m, leftSec: Math.max(0, m.leftSec - sec) })),
        rockets: B.field.rockets.map(r => between(rk.get(r.id), r, t)), mines: A.field.mines,
      },
      monsters: B.monsters.map(m => between(mo.get(m.id), m, t)), webs: A.webs, items: latest.v.items,
      // My own state is always the newest.
      players: B.players.map(p => {
        const q = pl.get(p.id), move = { shots: (q ?? p).shots.map(x => along(x, shotVel(x), sec)), missiles: (q ?? p).missiles.map(x => along(x, { x: x.dir.x * MISSILE_SPEED, y: x.dir.y * MISSILE_SPEED }, sec)) };
        if (p.id === this.me && me) return { ...me, ...move };
        return { ...between(q, p, t), ...move, heading: q ? q.heading + Math.atan2(Math.sin(p.heading - q.heading), Math.cos(p.heading - q.heading)) * t : p.heading };
      }),
    };
  }
}
