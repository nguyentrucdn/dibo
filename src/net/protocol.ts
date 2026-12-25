import type { Battle, BattleMode, BattlePlayer, PlayerInput, Puddle, Role, Web } from '../game/battle/types';
import type { PartyInput, PartyResults } from '../game/raid/party';
import type { SavedPlace } from '../game/save';
import type { RaidSnap } from './raidSnap';
import type { Castle, Monster, MonsterKind, Poof, PowerUp, Shot } from '../game/quests/types';

/** Bumped whenever messages change shape; a guest with another version is rejected. */
export const PROTOCOL_VERSION = 7;

/**
 * The largest message we ever send, in UTF-8 bytes of its JSON. PeerJS 1.5.5 refuses JSON messages of 16,300 bytes
 * or more ('message-too-big') and the link then closes, so every message must stay below this.
 */
export const MAX_MSG_BYTES = 16000;

/** A message's size on the wire: the UTF-8 bytes of its JSON. */
export const wireBytes = (m: Msg): number => new TextEncoder().encode(JSON.stringify(m)).length;

/** What you can play with friends: defend together, one side against the other, or Destroy the HQ. */
export type PlayMode = 'coop' | 'versus' | 'raid';

/** Everyone in the lobby, plus what's about to be played. (Task 4's lobby code imports this type.) */
export type LobbyState = {
  code: string;
  place: { kind: 'city'; id: string } | { kind: 'place'; place: SavedPlace };
  mode: PlayMode;
  players: { id: string; name: string; role: Role; host: boolean }[];
  started: boolean;
  /** A 2D game (else 3D). Only how it is drawn, so each player can still choose the other for themselves. */
  flat?: true;
};

/** The host starts the match: everyone builds the same battle from this. `roles` maps player id to side. */
export type StartMsg = { t: 'start'; seed: number; mode: PlayMode; place: LobbyState['place']; roles: Record<string, Role>; /** Destroy the HQ: the host's level. */ level?: number };

/** How a finished match is scored (Task 5 builds it from the final battle). */
export type Results = {
  mode: BattleMode;
  winner: 'castle' | 'monsters' | 'defenders' | 'attackers';
  players: { id: string; name: string; role: Role; zaps: number; breakIns: number; squashes: number; coins: number; mvp: boolean }[];
};

/** Everything that crosses the wire is one of these plain JSON objects, told apart by `t`. */
export type Msg =
  // guest -> host
  | { t: 'hello'; id: string; name: string; version: number }
  | { t: 'input'; pos: { x: number; y: number }; heading: number; fire: boolean; skill?: true }
  | { t: 'switchSide' }
  /** Change my name in the lobby (1–12 characters; ignored once started). */
  | { t: 'rename'; name: string }
  | { t: 'bye' }
  // host -> guest
  | { t: 'welcome'; you: string; lobby: LobbyState }
  | { t: 'reject'; reason: 'full' | 'started' | 'version' }
  | { t: 'lobby'; lobby: LobbyState }
  | StartMsg
  | { t: 'mapChunk'; i: number; n: number; data: string }
  | { t: 'snap'; s: Snapshot }
  | { t: 'over'; results: Results }
  | { t: 'hostLeft' }
  // Destroy the HQ: guest -> host, then host -> guest (raidSnap.ts)
  | { t: 'raidIn'; i: PartyInput }
  | { t: 'raidSnap'; s: RaidSnap }
  | { t: 'raidOver'; results: PartyResults };

/** A guest's per-step input message, with the position rounded to 0.1 m to keep it small. */
export function inputMsg(input: PlayerInput): Extract<Msg, { t: 'input' }> {
  return { t: 'input', pos: { x: r1(input.pos.x), y: r1(input.pos.y) }, heading: r2(input.heading), fire: input.fire, ...(input.skill ? { skill: true as const } : {}) };
}

const KINDS: MonsterKind[] = ['slime', 'ghost', 'zombie', 'brute', 'king', 'bat', 'frog', 'spider'];
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Rounded up to 0.1: a knocked-out player stays knocked out on the wire until the host has really respawned them. */
const up1 = (v: number): number => (v > 0 ? Math.ceil(v * 10) / 10 : 0);

/**
 * The battle squeezed onto the wire: short keys and number tuples, positions to 0.1 m, headings and directions to 0.01.
 * mo = monsters [id, kind, x, y, hp, air]; sh = shots [x, y, dx, dy, leftM, big, power]; it = items [id, x, y, ttl];
 * pf = poofs [x, y, ttl, bonk]; pd = puddles [x, y, ttl]; wb = webs [x, y, dx, dy, leftM];
 * p = players [id, role, x, y, heading, hearts, weapon, zaps, invuln, respawn, breakIns, squashes, hp, look, skillCooldown, skill, stun, stuck];
 * c = castle [x, y, r, ...gates]. Names aren't sent (everyone has them from the lobby), nor who fired a shot (only the
 * host scores hits); shots, items and poofs are capped (newest kept) so a snapshot always fits one message.
 */
export type Snapshot = {
  m: BattleMode; w: number; b: number; t: number; o: Battle['over']; bn: number;
  c: number[];
  mo: [number, number, number, number, number, 0 | 1][];
  sh: [number, number, number, number, number, 0 | 1, number][];
  it: [number, number, number, number][];
  pf: [number, number, number, 0 | 1][];
  pd: [number, number, number][];
  wb: [number, number, number, number, number][];
  p: [string, Role, number, number, number, number, number, number, number, number, number, number, number, MonsterKind | null, number, number, number, number][];
};

/** At most this many shots (the newest), items and poofs go in one snapshot: 8 players can't fire more than ~60 at once. */
export const SNAP_MAX_SHOTS = 60, SNAP_MAX_ITEMS = 8, SNAP_MAX_POOFS = 24;

/** The parts of a battle the screen draws; the host keeps the rest (cooldowns, spawn timers, seed) to itself. */
export type DrawnBattle = Pick<Battle, 'monsters' | 'shots' | 'items' | 'poofs' | 'puddles' | 'webs' | 'castle' | 'players' | 'wave' | 'breakIns' | 'timeLeftSec' | 'over' | 'mode' | 'bannerSec'>;

/** Squeeze the battle into a small snapshot for sending. */
export function packSnapshot(b: Battle): Snapshot {
  return {
    m: b.mode, w: b.wave, b: b.breakIns, t: r1(b.timeLeftSec), o: b.over, bn: r2(b.bannerSec),
    c: [r1(b.castle.pos.x), r1(b.castle.pos.y), r1(b.castle.r), ...b.castle.gates],
    mo: b.monsters.map(m => [m.id, KINDS.indexOf(m.kind), r1(m.pos.x), r1(m.pos.y), r2(m.hp), m.hop ? 1 : 0]),
    sh: b.shots.slice(-SNAP_MAX_SHOTS).map(s => [r1(s.pos.x), r1(s.pos.y), r2(s.dir.x), r2(s.dir.y), r1(s.leftM), s.big ? 1 : 0, s.power]),
    it: b.items.slice(-SNAP_MAX_ITEMS).map(i => [i.id, r1(i.pos.x), r1(i.pos.y), r1(i.ttl)]),
    pf: b.poofs.slice(-SNAP_MAX_POOFS).map(f => [r1(f.pos.x), r1(f.pos.y), r2(f.ttl), f.bonk ? 1 : 0]),
    pd: b.puddles.map(d => [r1(d.pos.x), r1(d.pos.y), up1(d.ttl)]),
    wb: b.webs.map(w => [r1(w.pos.x), r1(w.pos.y), r2(w.dir.x), r2(w.dir.y), r1(w.leftM)]),
    p: b.players.map(p => [
      p.id, p.role, r1(p.pos.x), r1(p.pos.y), r2(p.heading), p.hearts, p.weapon, p.zaps, r1(p.invulnSec), up1(p.respawnSec), p.breakIns, p.squashes, r2(p.hp), p.look,
      up1(p.skillCooldownSec), up1(p.skillSec), up1(p.stunSec), up1(p.stuckSec),
    ]),
  };
}

/**
 * Rebuild what the screen needs from a received snapshot (timers the screen doesn't use come back as 0). `names` maps
 * player id to name (from the lobby); an unknown player shows their id. Shots come back without a shooter.
 */
export function unpackSnapshot(s: Snapshot, names: Record<string, string> = {}): DrawnBattle {
  const castle: Castle = { pos: { x: s.c[0], y: s.c[1] }, r: s.c[2], gates: s.c.slice(3) };
  return {
    mode: s.m, wave: s.w, breakIns: s.b, timeLeftSec: s.t, over: s.o, bannerSec: s.bn, castle,
    // A frog in the air comes back with a hop that only says "airborne" (the host keeps the real path).
    monsters: s.mo.map(([id, k, x, y, hp, air]): Monster => ({ id, kind: KINDS[k], pos: { x, y }, hp, next: -1, ...(air ? { hop: { from: { x, y }, to: { x, y }, leftSec: 0 } } : {}) })),
    shots: s.sh.map(([x, y, dx, dy, leftM, big, power]): Shot => ({ pos: { x, y }, dir: { x: dx, y: dy }, leftM, power, by: '', ...(big ? { big: true } : {}) })),
    items: s.it.map(([id, x, y, ttl]): PowerUp => ({ id, pos: { x, y }, ttl })),
    poofs: s.pf.map(([x, y, ttl, bonk]): Poof => ({ pos: { x, y }, ttl, ...(bonk ? { bonk: true } : {}) })),
    puddles: s.pd.map(([x, y, ttl]): Puddle => ({ pos: { x, y }, ttl })),
    webs: s.wb.map(([x, y, dx, dy, leftM]): Web => ({ pos: { x, y }, dir: { x: dx, y: dy }, leftM })),
    players: s.p.map(([id, role, x, y, heading, hearts, weapon, zaps, invulnSec, respawnSec, breakIns, squashes, hp, look, skillCooldownSec, skillSec, stunSec, stuckSec]): BattlePlayer => ({
      id, name: names[id] ?? id, role, pos: { x, y }, heading, hearts, weapon, zaps, cooldownSec: 0, invulnSec, respawnSec, breakIns, squashes, squashCooldownSec: 0, hp, look,
      skillCooldownSec, skillSec, stunSec, stuckSec,
    })),
  };
}
