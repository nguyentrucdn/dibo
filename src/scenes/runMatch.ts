import { ATTACKER_SPEED, FIGHT_TIME_SEC, JUMP_M, JUMP_SEC, canFly, cooldownFor, driveSpeedMul, jumpLanding, leaping, startBattle } from '../game/battle/battle';
import type { BattlePlayer, PlayerInput, Role } from '../game/battle/types';
import { revealAround, type Fog } from '../game/fog';
import type { MonsterKind, QuestEnv } from '../game/quests/types';
import type { SavedPlace } from '../game/save';
import type { RunInput, RunState } from '../game/run';
import { MAX_SPEED, stepVehicle, type Modifiers, type Vehicle } from '../game/vehicle';
import { roadAt } from '../map/spatial';
import type { Vec2 } from '../map/types';
import { MatchGuest, MatchHost } from '../net/match';
import type { MatchCtx } from '../net/matchContext';
import type { DrawnBattle, Results } from '../net/protocol';
import type { GuestSession, HostSession } from '../net/session';

/** Guests send their pose this often (20 Hz). */
const SEND_EVERY_SEC = 0.05;
/** The host holds the clock until every guest has said they're in (sent an input), or this long at most. */
export const READY_WAIT_SEC = 20;
const MAX_DT = 0.1, VEHICLE_MAX_DT = 0.05;
const BOUNCE = -0.3, WOBBLE_SEC = 0.6;

export type MatchEnd = { kind: 'results'; results: Results } | { kind: 'hostLeft' };

/** One frame of the match as this player sees it. `view` is null until there's a battle to draw. */
export type MatchFrame = { view: DrawnBattle | null; vehicle: Vehicle; me: BattlePlayer | null; waiting: boolean; fired: boolean };

type HostSide = { match: MatchHost; session: HostSession; inputs: Record<string, PlayerInput>; notReady: Set<string>; waitSec: number; waiting: boolean };
type GuestSide = { match: MatchGuest; session: GuestSession; got: boolean; sendSec: number; fire: boolean; skill: boolean };

/** Face along the street at `pos`, pointing away from the castle (or straight away from it off-road). */
function startHeading(env: QuestEnv, pos: Vec2, castle: Vec2): number {
  const away = Math.atan2(pos.y - castle.y, pos.x - castle.x);
  const street = roadAt(env.index, pos);
  if (!street) return away;
  const along = Math.atan2(street.dir.y, street.dir.x);
  return Math.cos(along - away) >= 0 ? along : along + Math.PI;
}

/**
 * A round with friends, for the run scene: drives this player's own tank or monster, talks to the other players
 * (host: runs the battle and sends snapshots; guest: sends its pose and draws the host's snapshots), and handles
 * respawn jumps, the attacker's squash bounce and the end of the round. The scene only draws what `step` returns.
 */
export class MatchRun {
  readonly me: string;
  readonly role: Role;
  readonly mode: 'coop' | 'versus';
  readonly names: Record<string, string>;
  readonly isHost: boolean;
  /** An attacker's monster look (null for a tank). */
  readonly look: MonsterKind | null;
  /** The Anywhere place being played, if any (it joins the recent places when the round counts). */
  readonly place: SavedPlace | undefined;
  vehicle: Vehicle;
  /** Set once the round is over for this player (results, or the host is gone). */
  ended: MatchEnd | null = null;
  private onEnd: (e: MatchEnd) => void = () => {};
  private mods: Modifiers;
  private host: HostSide | null = null;
  private guest: GuestSide | null = null;
  private wasOut = false;
  private squashes = 0;
  private localCooldown = 0;
  /** A frog player's leap in progress (from → to over JUMP_SEC), and its skill timer last frame (a rise from 0 starts a leap). */
  private leap: { from: Vec2; to: Vec2; t: number } | null = null;
  private lastSkillSec = 0;
  private castle: Vec2; private castleR = 0;
  /** Where the castle is and how big. */
  get site() { return { pos: this.castle, r: this.castleR }; }
  private readonly onPageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.leave(); };

  constructor(private env: QuestEnv, private fog: Fog, ctx: MatchCtx) {
    const { start, names } = ctx;
    this.me = ctx.me;
    this.names = names;
    this.mode = start.mode === 'versus' ? 'versus' : 'coop';
    this.role = start.roles[ctx.me] ?? 'defender';
    this.isHost = ctx.role === 'host';
    this.place = ctx.place;
    let look: MonsterKind | null = null;
    this.mods = { grip: 1, speedMul: this.role === 'attacker' ? ATTACKER_SPEED / MAX_SPEED : 1 };
    let from: Vec2;
    if (ctx.role === 'host') {
      const session = ctx.session as HostSession;
      const match = new MatchHost(env, start, ctx.me, names);
      const notReady = new Set(Object.keys(start.roles).filter(id => id !== ctx.me));
      const h: HostSide = (this.host = { match, session, inputs: {}, notReady, waitSec: 0, waiting: notReady.size > 0 });
      session.onInput((id, input) => { h.inputs[id] = input; h.notReady.delete(id); });
      session.onLeave(id => { if (this.ended) return; match.drop(id); delete h.inputs[id]; h.notReady.delete(id); });
      const mine = match.battle.players.find(p => p.id === ctx.me);
      from = mine?.pos ?? match.battle.castle.pos;
      look = mine?.look ?? null;
      this.castle = match.battle.castle.pos; this.castleR = match.battle.castle.r;
    } else {
      const session = ctx.session as GuestSession;
      const match = new MatchGuest(ctx.me, names);
      const g: GuestSide = (this.guest = { match, session, got: false, sendSec: SEND_EVERY_SEC, fire: false, skill: false });
      // The same seed builds the same battle: that's where we start, before the host's first snapshot arrives.
      const players = Object.entries(start.roles).map(([id, role]) => ({ id, name: names[id] ?? id, role }));
      const { battle, starts } = startBattle(env, start.seed, this.mode, players);
      from = starts[ctx.me] ?? battle.castle.pos;
      look = battle.players.find(p => p.id === ctx.me)?.look ?? null;
      this.castle = battle.castle.pos; this.castleR = battle.castle.r;
      session.onSnapshot(s => { if (!this.ended) { match.push(s, performance.now()); g.got = true; } });
      session.onOver(r => { if (!this.ended) { this.end({ kind: 'results', results: r }); session.leave(); } });
      session.onHostLeft(() => this.end({ kind: 'hostLeft' }));
      session.onDrop(() => this.end({ kind: 'hostLeft' }));
    }
    this.look = look;
    this.vehicle = { pos: { ...from }, heading: startHeading(env, from, this.castle), speed: 0, wobbleSec: 0 };
    window.addEventListener('pagehide', this.onPageHide);
  }

  /** Called once when the round ends for this player (possibly straight away, if the host already left). */
  whenOver(cb: (e: MatchEnd) => void): void {
    this.onEnd = cb;
    if (this.ended) cb(this.ended);
  }

  /** A run state for the scene's setup: Monster mayhem, our vehicle at its start, no stops or chaos. */
  initialRunState(): RunState {
    return {
      quest: { kind: 'fight', stops: [], timeLeftSec: FIGHT_TIME_SEC, totalTimeSec: FIGHT_TIME_SEC, over: false, seed: 0, counters: { hearts: 3, zaps: 0, weapon: 1 } },
      vehicle: this.vehicle, elapsedSec: 0, packageMood: 100, chaos: [], chaosStarted: [], bumpCooldownSec: 0, fog: this.fog, weather: { kind: 'sunny', gustInSec: 0 },
    };
  }

  step(dtSec: number, drive: RunInput, nowMs: number): MatchFrame {
    const dt = Math.min(Math.max(dtSec, 0), MAX_DT);
    let view: DrawnBattle | null = null, waiting = false, fired = false;
    const mine = () => view?.players.find(p => p.id === this.me) ?? null;
    const canFire = this.role === 'defender';
    if (this.host) {
      const h = this.host;
      if (h.waiting) {
        h.waitSec += dt;
        if (h.notReady.size === 0 || h.waitSec >= READY_WAIT_SEC) h.waiting = false;
      }
      view = h.match.battle;
      waiting = h.waiting;
      if (!waiting && !this.ended) {
        const out = !!mine()?.respawnSec;
        if (!out) this.drive(drive, dt, mine(), view);
        fired = canFire && !out && this.fireLocally(drive.honk, mine(), dt);
        const r = h.match.step(dt, { pos: this.vehicle.pos, heading: this.vehicle.heading, fire: canFire && drive.honk, skill: !canFire && drive.honk }, h.inputs);
        h.inputs = {};   // each guest pose counts once: a stale one must never pull a respawned tank back
        if (r.snapshot) h.session.broadcast({ t: 'snap', s: r.snapshot });
        if (r.over) {
          h.session.broadcast({ t: 'over', results: r.over });
          this.end({ kind: 'results', results: r.over });
          h.session.close();
        }
      }
    } else if (this.guest) {
      const g = this.guest;
      waiting = !g.got;
      if (g.got) view = g.match.view(nowMs);
      // Jump / bounce first, so the pose we send already starts from where the host put us.
      const now = mine();
      if (now) this.follow(now);
      const out = !!now?.respawnSec;
      if (!waiting && !out && !this.ended) {
        this.drive(drive, dt, now, view);
        fired = canFire && this.fireLocally(drive.honk, now, dt);
      }
      // Send our pose at 20 Hz (also while waiting: that tells the host we're in), but not while knocked out.
      // A skill press is a single tap: latch it until the next send so the host can't miss it.
      g.fire ||= canFire && drive.honk && !waiting;
      g.skill ||= !canFire && drive.honk && !waiting;
      g.sendSec += dt;
      if (g.sendSec >= SEND_EVERY_SEC && !out && !this.ended) {
        g.sendSec = 0;
        g.session.sendInput({ pos: this.vehicle.pos, heading: this.vehicle.heading, fire: g.fire, ...(g.skill ? { skill: true } : {}) });
        g.fire = false; g.skill = false;
      }
    }
    const me = mine();
    if (me && this.host) this.follow(me);   // the host's battle has just stepped: catch up with it
    return { view, vehicle: this.vehicle, me, waiting, fired };
  }

  /** Leave the round on purpose (menu, closing the page): the host ends it for everyone, a guest just goes. */
  leave(): void {
    if (this.host) this.host.session.close();
    else this.guest?.session.leave();
    this.ended ??= { kind: 'hostLeft' };
    this.dispose();
  }

  dispose(): void { window.removeEventListener('pagehide', this.onPageHide); }

  private end(e: MatchEnd): void {
    if (this.ended) return;
    this.ended = e;
    this.dispose();
    this.onEnd(e);
  }

  /** Drive our own vehicle; the battle decides how fast (monster cap, a brute's charge, a tank in goo). */
  private drive(input: RunInput, dt: number, me: BattlePlayer | null, view: DrawnBattle | null): void {
    if (me) this.mods = { ...this.mods, speedMul: driveSpeedMul({ ...me, pos: this.vehicle.pos }, view?.puddles ?? []), fly: canFly(me) };
    // The host has started our frog's JUMP: leap ahead over anything (or don't, if there's nowhere open to land).
    if (me && leaping(me) && this.lastSkillSec === 0 && !this.leap) {
      const to = jumpLanding(this.env, this.vehicle.pos, this.vehicle.heading, JUMP_M);
      if (to) this.leap = { from: { ...this.vehicle.pos }, to, t: 0 };
    }
    this.lastSkillSec = me?.skillSec ?? 0;
    if (this.leap) {
      const l = this.leap;
      l.t = Math.min(JUMP_SEC, l.t + dt);
      const k = l.t / JUMP_SEC;
      this.vehicle = { ...this.vehicle, pos: { x: l.from.x + (l.to.x - l.from.x) * k, y: l.from.y + (l.to.y - l.from.y) * k } };
      if (l.t >= JUMP_SEC) this.leap = null;
      revealAround(this.fog, this.vehicle.pos);
      return;
    }
    // Webbed in place: no driving until it wears off.
    if (me && me.stuckSec > 0) { this.vehicle = { ...this.vehicle, speed: 0 }; return; }
    const n = Math.ceil(dt / VEHICLE_MAX_DT);
    for (let i = 0; i < n; i++) this.vehicle = stepVehicle(this.vehicle, input, dt / n, this.env.index, this.mods).v;
    revealAround(this.fog, this.vehicle.pos);
  }

  /** Our own barrel kicks back the moment we fire (not while a roar has us stunned); the host decides the actual goo. */
  private fireLocally(held: boolean, me: BattlePlayer | null, dt: number): boolean {
    this.localCooldown = Math.max(0, this.localCooldown - dt);
    if (!held || this.localCooldown > 0 || (me?.stunSec ?? 0) > 0) return false;
    this.localCooldown = cooldownFor(me?.weapon ?? 1);
    return true;
  }

  /** Respawned: jump to where the battle put us. Squashed a tank (attacker): bounce back off it. */
  private follow(me: BattlePlayer): void {
    const out = me.respawnSec > 0;
    if (out) this.vehicle = { ...this.vehicle, speed: 0 };
    if (out) this.leap = null;
    if (this.wasOut && !out) this.vehicle = { pos: { ...me.pos }, heading: startHeading(this.env, me.pos, this.castle), speed: 0, wobbleSec: 0 };
    this.wasOut = out;
    if (me.squashes > this.squashes) this.vehicle = { ...this.vehicle, speed: this.vehicle.speed * BOUNCE, wobbleSec: WOBBLE_SEC };
    this.squashes = me.squashes;
  }
}
