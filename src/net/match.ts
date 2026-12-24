import { removePlayer, startBattle, stepBattle } from '../game/battle/battle';
import type { Battle, BattlePlayer, PlayerInput } from '../game/battle/types';
import type { QuestEnv } from '../game/quests/types';
import { addRecentPlace, applyRun, type SaveData, type SavedPlace } from '../game/save';
import { packSnapshot, unpackSnapshot, type DrawnBattle, type Results, type Snapshot, type StartMsg } from './protocol';

export type { Results } from './protocol';

/** Snapshots go out about 15 times a second; guests draw everyone else this far in the past. */
export const SNAPSHOT_EVERY_SEC = 1 / 15;
export const INTERP_DELAY_MS = 100;
/** A player who moved further than this between two snapshots was teleported (respawned): draw them there, don't slide. */
export const SNAP_JUMP_M = 30;
const KEEP_SNAPSHOTS = 12;

const COOP_SAVED_BONUS = 50, PER_ZAP = 3, PER_BREAK_IN = 10, VERSUS_WIN = 30, VERSUS_LOSS = 10;

/** The versus score that decides a side's MVP: zaps for defenders, break-ins and squashes for attackers. */
const score = (p: BattlePlayer) => (p.role === 'attacker' ? p.breakIns * PER_BREAK_IN + p.squashes : p.zaps);

/** Score a finished battle: who won, each player's coins, and the MVP (ties go to the first in player order). */
export function matchResults(b: Battle): Results {
  const versus = b.mode === 'versus';
  const winner: Results['winner'] = versus
    ? (b.over === 'attackersWin' ? 'attackers' : 'defenders')
    : (b.over === 'complete' ? 'castle' : 'monsters');
  const winningRole = winner === 'attackers' ? 'attacker' : 'defender';
  const pool = versus ? b.players.filter(p => p.role === winningRole) : b.players;
  let top: BattlePlayer | undefined;
  for (const p of pool) if (!top || score(p) > score(top)) top = p;
  return {
    mode: b.mode, winner,
    players: b.players.map(p => {
      const base = versus ? (p.role === winningRole ? VERSUS_WIN : VERSUS_LOSS) : (winner === 'castle' ? COOP_SAVED_BONUS : 0);
      return {
        id: p.id, name: p.name, role: p.role, zaps: p.zaps, breakIns: p.breakIns, squashes: p.squashes,
        coins: base + PER_ZAP * p.zaps + (versus ? PER_BREAK_IN * p.breakIns : 0), mvp: p === top,
      };
    }),
  };
}

/** The host's side of a round: owns the battle, steps it with everyone's inputs, and says when to send a snapshot. */
export class MatchHost {
  readonly battle: Battle;
  private acc = 0;
  private finished = false;

  /** `names` maps player id to display name (the start message carries only roles); a missing name falls back to the id. */
  constructor(private env: QuestEnv, start: StartMsg, private hostId: string, names: Record<string, string> = {}) {
    const players = Object.entries(start.roles).map(([id, role]) => ({ id, name: names[id] ?? id, role }));
    this.battle = startBattle(env, start.seed, start.mode === 'versus' ? 'versus' : 'coop', players).battle;
  }

  step(dt: number, myInput: PlayerInput, guestInputs: Record<string, PlayerInput>): { snapshot?: Snapshot; over?: Results } {
    if (this.finished) return {};
    stepBattle(this.battle, dt, this.env, { ...guestInputs, [this.hostId]: myInput });
    const out: { snapshot?: Snapshot; over?: Results } = {};
    this.acc += dt;
    const done = this.battle.over !== false;
    if (this.acc >= SNAPSHOT_EVERY_SEC - 1e-9 || done) {
      this.acc = Math.max(0, this.acc - SNAPSHOT_EVERY_SEC);
      out.snapshot = packSnapshot(this.battle);
    }
    if (done) { this.finished = true; out.over = matchResults(this.battle); }
    return out;
  }

  /** A guest left: their tank goes, and the round carries on. */
  drop(id: string): void { removePlayer(this.battle, id); }
}

type Stamped = { at: number; d: DrawnBattle };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** The guest's side: keeps recent snapshots and draws the world a moment in the past so motion looks smooth. */
export class MatchGuest {
  private snaps: Stamped[] = [];

  /**
   * `me` is the guest's own player id: that tank is driven locally, so it is never interpolated. `names` maps player
   * id to name (from the lobby): snapshots don't carry names.
   */
  constructor(private me: string = '', private names: Record<string, string> = {}) {}

  push(s: Snapshot, atMs: number): void {
    this.snaps.push({ at: atMs, d: unpackSnapshot(s, this.names) });
    if (this.snaps.length > KEEP_SNAPSHOTS) this.snaps.shift();
  }

  view(nowMs: number): DrawnBattle {
    const snaps = this.snaps;
    if (!snaps.length) throw new Error('MatchGuest.view before any snapshot');
    const latest = snaps[snaps.length - 1];
    const target = nowMs - INTERP_DELAY_MS;
    if (snaps.length === 1 || target >= latest.at) return latest.d;
    if (target <= snaps[0].at) return this.withMe(snaps[0].d, latest.d);
    let i = 1;
    while (snaps[i].at < target) i++;
    const a = snaps[i - 1], b = snaps[i];
    const t = (target - a.at) / (b.at - a.at || 1);
    const before = new Map(a.d.players.map(p => [p.id, p]));
    const mon = new Map(a.d.monsters.map(m => [m.id, m]));
    return this.withMe({
      ...b.d,
      players: b.d.players.map(p => {
        const q = before.get(p.id);
        const jumped = q && Math.hypot(p.pos.x - q.pos.x, p.pos.y - q.pos.y) > SNAP_JUMP_M;
        return q && !jumped ? { ...p, pos: { x: lerp(q.pos.x, p.pos.x, t), y: lerp(q.pos.y, p.pos.y, t) }, heading: lerpAngle(q.heading, p.heading, t) } : p;
      }),
      monsters: b.d.monsters.map(m => {
        const q = mon.get(m.id);
        return q ? { ...m, pos: { x: lerp(q.pos.x, m.pos.x, t), y: lerp(q.pos.y, m.pos.y, t) } } : m;
      }),
    }, latest.d);
  }

  /** Our own tank always shows the newest snapshot's values. */
  private withMe(d: DrawnBattle, latest: DrawnBattle): DrawnBattle {
    const mine = latest.players.find(p => p.id === this.me);
    if (!mine) return d;
    return { ...d, players: d.players.map(p => (p.id === this.me ? mine : p)) };
  }
}

/** A finished round counts as a run: coins, fog and explored % are kept, and a place sent by the host joins the recent places. */
export function matchSaveEffect(save: SaveData, placeId: string, coins: number, fogKeys: string[], explored: number, place?: SavedPlace): SaveData {
  const s = applyRun(save, placeId, coins, fogKeys, explored);
  return place ? addRecentPlace(s, place) : s;
}
