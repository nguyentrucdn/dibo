import { dashing, newAbilities, pressDash, tickAbilities, type Abilities } from '../game/abilities';
import { revealAround, type Fog } from '../game/fog';
import type { Fx } from '../game/fx';
import type { QuestEnv } from '../game/quests/types';
import { newParty, type PartyInput, type PartyResults } from '../game/raid/party';
import type { RaidState } from '../game/raid/raid';
import { driveStep, type RunInput, type RunState } from '../game/run';
import type { SavedPlace } from '../game/save';
import { roadAt } from '../map/spatial';
import type { MatchCtx } from '../net/matchContext';
import { RaidGuest, RaidHost, raidTeam } from '../net/raidMatch';
import { raidQuest, viewRaid, type RaidView, type ViewPlayer } from '../net/raidSnap';
import type { GuestSession, HostSession } from '../net/session';

const SEND_EVERY_SEC = 0.05, READY_WAIT_SEC = 20, MAX_DT = 0.1, WOBBLE_SEC = 0.6;
/** Waits between tries at getting back into the raid (about 15 s in all). */
const BACKOFF_MS = [0, 1000, 2000, 4000, 8000];
export type RaidEnd = { kind: 'results'; results: PartyResults } | { kind: 'hostLeft' };

/**
 * Destroy the HQ with friends, for the run scene: drives this player's vehicle, talks to the others (host: runs the raid; guest: sends its
 * position and shows the host's snapshots) and gives the scene an ordinary raid to draw (`state`), plus who else is there (`mates`).
 */
export class RaidRun {
  readonly me: string;
  readonly isHost: boolean;
  readonly place: SavedPlace | undefined;
  state: RunState;
  mates: ViewPlayer[] = [];
  /** Me, as the raid has me (knocked out, for how long). */
  self: ViewPlayer;
  waiting = true;
  /** A guest whose connection dropped is trying to get back. */
  lost = false;
  ended: RaidEnd | null = null;
  private plan: RaidState;
  private view: RaidView;
  private ab: Abilities = newAbilities('deflect');
  private host: { run: RaidHost; session: HostSession; notReady: Set<string>; waitSec: number } | null = null;
  private guest: { run: RaidGuest; session: GuestSession; sendSec: number; press: Partial<PartyInput> } | null = null;
  private jump = 0;
  private invuln = 0;
  private banner: { text: string; sec: number } | null = null;
  private pending: RaidEnd | null = null;
  private left = false;
  private retrying = false;
  private readonly onPageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.leave(); };

  constructor(private env: QuestEnv, private fog: Fog, ctx: MatchCtx) {
    const { start, names } = ctx;
    this.me = ctx.me; this.isHost = ctx.role === 'host'; this.place = ctx.place;
    // The same seed lays out the same raid everywhere: that's what we show before the host's first snapshot.
    const party = newParty(env, start.seed, raidTeam(start, names), start.level ?? 1);
    this.plan = party.raid; this.view = viewRaid(party);
    if (ctx.role === 'host') {
      const session = ctx.session as HostSession, run = new RaidHost(env, start, ctx.me, names), h = (this.host = { run, session, notReady: new Set(Object.keys(start.roles).filter(id => id !== ctx.me)), waitSec: 0 });
      // Someone may have left while we were loading: nobody said so to this raid.
      const here = new Set(session.state.players.map(p => p.id));
      for (const id of Object.keys(start.roles)) if (!here.has(id)) { h.notReady.delete(id); run.drop(id); }
      session.onHubLost(() => { void this.getCodeBack(session, ctx.rehost); });
      session.onRaidInput((id, i) => { h.notReady.delete(id); if (!this.ended) run.hear(id, i); });
      session.onLeave(id => { h.notReady.delete(id); if (!this.ended) run.drop(id); });
    } else {
      const session = ctx.session as GuestSession, run = new RaidGuest(ctx.me), g = (this.guest = { run, session, sendSec: SEND_EVERY_SEC, press: {} });
      session.onRaidSnap(s => { if (!this.ended) { g.run.push(s, performance.now()); this.lost = false; } });
      session.onRaidOver(results => { this.pending ??= { kind: 'results', results }; });
      session.onHostLeft(() => { this.pending ??= { kind: 'hostLeft' }; });
      session.onReject(() => { this.pending ??= { kind: 'hostLeft' }; });
      session.onDrop(() => { if (!this.pending && !this.left) void this.comeBack(session, ctx.rejoin); });
    }
    this.self = this.view.players.find(p => p.id === this.me) ?? this.view.players[0];
    const from = this.self.pos, street = roadAt(env.index, from);
    this.state = {
      quest: raidQuest(this.view, this.me, this.plan, []),
      vehicle: { pos: { ...from }, heading: street ? Math.atan2(street.dir.y, street.dir.x) : 0, speed: 0, wobbleSec: 0 },
      elapsedSec: 0, packageMood: 100, chaos: [], chaosStarted: [], bumpCooldownSec: 0, fog, weather: { kind: 'sunny', gustInSec: 0 },
    };
    if (typeof window !== 'undefined') window.addEventListener('pagehide', this.onPageHide);
  }

  step(dtSec: number, input: RunInput, nowMs: number): void {
    const dt = Math.min(Math.max(dtSec, 0), MAX_DT), out = this.self.outSec > 0 || this.self.gone, playing = !this.waiting && !out && !this.ended;
    const pressed: Partial<PartyInput> = {};
    if (playing) {
      // Your own dash starts at once; the host hears of it with your position.
      if (input.dash && pressDash(this.ab, this.state.vehicle.pos, this.state.vehicle.heading)) pressed.dash = true;
      if (input.ability) pressed.skill = true;
      if (input.special) pressed.special = true;
      if (input.swap) pressed.swap = true;
      driveStep(this.state, input, dt, this.env);
      revealAround(this.fog, this.state.vehicle.pos);
      this.state.elapsedSec += dt;
    } else this.state.vehicle = { ...this.state.vehicle, speed: 0 };
    const v = this.state.vehicle, mine = (more: Partial<PartyInput>): PartyInput => ({ pos: { x: round(v.pos.x, 10), y: round(v.pos.y, 10) }, heading: round(v.heading, 100), speed: round(v.speed, 10), fire: playing && input.honk, jump: this.jump, ...more });
    let fx: Fx[] = [];
    if (this.host) {
      const h = this.host;
      if (this.waiting) { h.waitSec += dt; if (h.notReady.size === 0 || h.waitSec >= READY_WAIT_SEC) this.waiting = false; }
      if (!this.waiting && !this.ended) {
        const r = h.run.step(dt, mine(pressed));
        this.view = r.view; fx = r.fx;
        if (r.send) h.session.broadcast({ t: 'raidSnap', s: r.send });
        if (r.over) { h.session.broadcast({ t: 'raidOver', results: r.over }); h.session.close(); this.end({ kind: 'results', results: r.over }); }
      }
    } else if (this.guest) {
      const g = this.guest;
      if (g.run.got) { this.waiting = false; this.view = g.run.view(nowMs); fx = g.run.takeFx(nowMs); }
      Object.assign(g.press, pressed);
      g.sendSec += dt;
      // (Also while waiting, which tells the host we're in. Knocked out, there's nothing to say: but we're still here.)
      if (g.sendSec >= SEND_EVERY_SEC && !this.ended && !this.pending && !this.lost) { g.sendSec = 0; g.session.sendRaidInput(mine(g.press)); g.press = {}; }
      // The last of the raid is shown before its results.
      if (this.pending && (this.pending.kind === 'hostLeft' || !g.run.got || g.run.shown(nowMs))) { this.end(this.pending); if (this.pending.kind === 'results') g.session.leave(); }
    }
    this.sync(dt, fx);
  }

  /** Our own state from the raid: put somewhere else, hurt, and the quest to draw. */
  private sync(dt: number, fx: Fx[]): void {
    const me = this.view.players.find(p => p.id === this.me);
    if (me) {
      if (me.jump !== this.jump) { this.jump = me.jump; const street = roadAt(this.env.index, me.pos); this.state.vehicle = { pos: { ...me.pos }, heading: street ? Math.atan2(street.dir.y, street.dir.x) : 0, speed: 0, wobbleSec: 0 }; }
      else if (me.invuln > this.invuln + 0.5 && me.outSec === 0) this.state.vehicle = { ...this.state.vehicle, wobbleSec: WOBBLE_SEC };
      this.invuln = me.invuln; this.self = me;
      // A banner is one message, however many snapshots carry it.
      const b = me.own.banner;
      this.banner = b && this.banner && b.text === this.banner.text && b.sec <= this.banner.sec + 0.01 ? Object.assign(this.banner, { sec: b.sec }) : b ? { ...b } : null;
    }
    this.mates = this.view.players.filter(p => p.id !== this.me && !p.gone);
    tickAbilities(this.ab, dt);
    const q = raidQuest(this.view, this.me, this.plan, [...this.ab.fx.splice(0), ...fx]);
    q.arsenal!.banner = this.banner;
    q.abilities = { ...q.abilities!, dashSec: this.ab.dashSec, dashCd: this.ab.dashCd };
    // Dashing breaks a web, before the host has heard of it.
    if (dashing(this.ab)) q.arsenal!.stuckSec = 0;
    if (this.ended?.kind === 'results') q.over = this.ended.results.won ? 'complete' : 'defeated';
    this.state.quest = q;
  }

  /** The code's registration was lost: friends still here stay, but nobody could come back until we have it again. */
  private async getCodeBack(session: HostSession, rehost?: MatchCtx['rehost']): Promise<void> {
    if (this.retrying || !rehost) return;
    this.retrying = true;
    for (let i = 0; !this.left && !this.ended; i++) {
      await new Promise(r => setTimeout(r, BACKOFF_MS[Math.min(i, BACKOFF_MS.length - 1)]));
      if (this.left || this.ended) break;
      const hub = await rehost().catch(() => null);
      if (!hub) continue;
      this.retrying = false;
      if (this.left || this.ended) hub.close(); else session.rehost(hub);
      return;
    }
    this.retrying = false;
  }

  /** The connection to the host dropped: try to get back in for a while. */
  private async comeBack(session: GuestSession, rejoin?: MatchCtx['rejoin']): Promise<void> {
    if (this.retrying) return;
    this.lost = this.retrying = true;
    for (const wait of rejoin ? BACKOFF_MS : []) {
      await new Promise(r => setTimeout(r, wait));
      if (this.left || this.pending || this.ended) return;
      const link = await rejoin!().catch(() => null);
      if (!link) continue;
      if (this.left || this.ended) { link.close(); return; }
      this.retrying = false;
      session.reconnect(link);
      return;   // `lost` ends with the next snapshot; another drop starts this again
    }
    this.pending ??= { kind: 'hostLeft' };
  }

  /** Leave on purpose: the host ends it for everyone, a guest just goes. */
  leave(): void {
    if (this.left) return;
    this.left = true;
    if (this.host) this.host.session.close(); else this.guest?.session.leave();
    this.ended ??= { kind: 'hostLeft' };
    this.dispose();
  }
  dispose(): void { if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.onPageHide); }
  private end(e: RaidEnd): void { if (!this.ended) { this.ended = e; this.dispose(); } }
}
const round = (v: number, k: number) => Math.round(v * k) / k;
