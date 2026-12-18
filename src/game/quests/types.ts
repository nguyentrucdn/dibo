import type { SpatialIndex } from '../../map/spatial';
import type { MapData, Poi, Vec2 } from '../../map/types';

export type QuestKind = 'classic' | 'batch' | 'combo' | 'fight';

export type MonsterKind = 'slime' | 'ghost' | 'zombie' | 'brute' | 'king';
/** `next`: road node it's walking to (−1 = not chosen yet). */
export type Monster = { id: number; kind: MonsterKind; pos: Vec2; hp: number; next: number };
export type Shot = { pos: Vec2; dir: Vec2; leftM: number; big?: boolean; power: number };
export type PowerUp = { id: number; pos: Vec2; ttl: number };
export type Poof = { pos: Vec2; ttl: number; bonk?: boolean };
/** Fight quest state: monsters, goo shots in flight, sparkle poofs to draw. */
/** The castle you defend: centre, wall radius (m), and the street nodes around it monsters aim for. */
export type Castle = { pos: Vec2; r: number; gates: number[] };
export type FightState = { monsters: Monster[]; shots: Shot[]; poofs: Poof[]; items: PowerUp[]; itemInSec: number; castle: Castle; wave: number; toSpawn: number; bannerSec: number; spawnInSec: number; cooldownSec: number; invulnSec: number; nextId: number };

/** A place the player must reach. Only `active` stops show arrows/markers and can be reached. */
export type Stop = {
  id: string;
  role: 'pickup' | 'dropoff';
  poi: Poi;
  /** Drivable road point to reach (POIs can sit inside buildings). */
  target: Vec2;
  status: 'waiting' | 'active' | 'done';
  /** 1-based label drawn on arrows/markers; 0 = none. */
  num: number;
  /** Has a fact card (shown on the results screen when delivered). */
  featured: boolean;
};

/** Plain data only (no functions, no Phaser): later it can be saved or sent over the network. */
export type QuestState = {
  kind: QuestKind;
  stops: Stop[];
  timeLeftSec: number;
  totalTimeSec: number;
  over: false | 'complete' | 'timeout' | 'exhausted' | 'defeated' | 'overrun';
  /** Random state, advanced by takeRng, so quest logic stays deterministic. */
  seed: number;
  counters: Record<string, number>;
  note?: string;
  fight?: FightState;
};

export type QuestEnv = { map: MapData; index: SpatialIndex; featured: ReadonlySet<string>; level: number };
export type ArriveEffect = { resetMood?: boolean; newChaosWindowSec?: number };
export type QuestResult = { success: boolean; stars: 0 | 1 | 2 | 3; coins: number; lines: string[]; factPoiId?: string; chain?: number };

export interface QuestDef {
  kind: QuestKind;
  start(env: QuestEnv, seed: number): { quest: QuestState; start: Vec2 };
  onArrive(q: QuestState, stop: Stop, env: QuestEnv, ctx: { pos: Vec2; packageMood: number }): ArriveEffect;
  result(q: QuestState, packageMood: number): QuestResult;
  hud(q: QuestState): { task: string; badge?: string };
  /** Quests that bring their own trouble (fight) skip traffic/ducks/cats. */
  noChaos?: boolean;
  /** Per-frame logic for quests with moving things (fight). `fire` = Space / FIRE pressed this frame. */
  tick?(q: QuestState, dt: number, env: QuestEnv, ctx: { pos: Vec2; heading: number; fire: boolean }): void;
}
