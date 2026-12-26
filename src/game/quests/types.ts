import type { SpatialIndex } from '../../map/spatial';
import type { MapData, Poi, Vec2 } from '../../map/types';
import type { Battle } from '../battle/types';
import type { EnemyField } from '../enemies';
import type { BreakState, Carry } from '../breakthrough';
import type { Arsenal } from '../arsenal';
import type { SkyMind } from '../skyMonsters';
import type { RaidState } from '../raid/raid';
import type { Abilities, SkillId } from '../abilities';

export type QuestKind = 'classic' | 'batch' | 'combo' | 'fight' | 'taxi' | 'pup' | 'race' | 'survival' | 'breakthrough' | 'raid' | 'sky';

/** Only in Flight Survival (skyMonsters.ts); the others are drawn in 2D too. */
export type SkyMonsterKind = 'wasp' | 'jelly' | 'eye' | 'gargoyle' | 'phoenix' | 'dragon' | 'serpent';
export type StreetMonsterKind = 'slime' | 'ghost' | 'zombie' | 'brute' | 'king' | 'bat' | 'frog' | 'spider' | 'splitter' | 'mini' | 'boomBug' | 'beetle' | 'mole' | 'witch';
export type MonsterKind = StreetMonsterKind | SkyMonsterKind;
/**
 * `next`: road node it's walking to (−1 = not chosen yet). `cd`: seconds until a frog's next hop or a spider's next web.
 * `stunSec`: stopped by an EMP for this long (solo only).
 * `hop`: a frog in the air, from → to, with `leftSec` to go (it can't be hit or touch anyone until it lands).
 */
export type Monster = { id: number; kind: MonsterKind; pos: Vec2; hp: number; next: number; cd?: number; stunSec?: number; hop?: { from: Vec2; to: Vec2; leftSec: number };
  /** A frog's last leap: what it was after, and how far that left it (m). */
  leapt?: { goal: Vec2; leftM: number };
  /** A Boom bug's burning fuse (s left), where a Beetle's armour faces (rad), and how long a Splitter's small ones can't hurt you. */
  fuse?: number; face?: number; harmlessSec?: number;
  /** Flying: you are in the air (Survival), or it hasn't got back to a street since. */
  wings?: boolean;
  /** What a Mole is doing, and for how long it has (`last`: it has come up its last time before the castle). */
  dig?: { state: 'under' | 'rise' | 'up'; sec: number; last?: boolean };
  /** What a Swamp witch is bringing back, and whether a monster is one it brought back. */
  brew?: { leftSec: number; kind: MonsterKind; pos: Vec2; skin: 0 | 1 | 2 }; back?: true;
  /** Solo fights: always drops an item. `skin`: its colour, when it isn't the one its number gives (a Splitter's small ones). */
  golden?: true; skin?: 0 | 1 | 2;
  /** Sky monsters: what one is up to, a Serpent's body behind its head, and whether a Phoenix has had its second life. */
  sky?: SkyMind; trail?: Vec2[]; reborn?: true };
/** `by`: id of the player who fired it (their zap if it lands). `high`: it has flown over a rooftop, so only flying monsters can be hit now. */
export type Shot = { pos: Vec2; dir: Vec2; leftM: number; big?: boolean; power: number; by: string; high?: boolean };
export type PowerUp = { id: number; pos: Vec2; ttl: number };
export type Poof = { pos: Vec2; ttl: number; bonk?: boolean };
/** The castle you defend: centre, wall radius (m), and the street nodes around it monsters aim for. */
export type Castle = { pos: Vec2; r: number; gates: number[] };
/** The battlefield shared by every player: monsters, goo shots in flight, power-ups, sparkle poofs, waves and timers. */
export type FightState = { monsters: Monster[]; shots: Shot[]; poofs: Poof[]; items: PowerUp[]; itemInSec: number; castle: Castle; wave: number; toSpawn: number; bannerSec: number; spawnInSec: number; nextId: number };

/** Taxi! passengers: each kind tips for a different driving style. */
export type RiderKind = 'hurry' | 'carsick' | 'party';
export type TaxiState = {
  rider: RiderKind; tip: number; tipClock: number; turnCooldown: number; lastHeading: number;
  fares: number; served: number; bestTip: number;
  bubble: { text: string; ttl: number } | null; bubbleCooldown: number;
};

/** Runaway pup: it walks the road graph edge from → to; plain data like the monsters. */
export type PupMode = 'wander' | 'sniff' | 'flee' | 'tired';
export type PupState = {
  pos: Vec2; from: number; to: number; goal: number; mode: PupMode; modeSec: number; fleeSec: number; caught: number;
  woof: { pos: Vec2; ttl: number } | null; woofInSec: number;
  /** Where the last woof came from (stays after the bubble fades, for the arrow); null until this pup woofs. */
  heard: Vec2 | null;
  /** A heart where the last pup was caught, fading out. */
  poof: { pos: Vec2; ttl: number } | null;
  hint: 'warmer' | 'colder' | 'same'; hintClock: number; lastDist: number;
};

/** Street race: gates in order, a 3 s countdown, and real race time. */
export type RaceState = {
  gates: Vec2[]; next: number; countdown: number; raceSec: number;
  course: string; targetSec: number; bestSec?: number;
};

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
  /** The fight quest runs a solo battle; its counters mirror players[0]. */
  fight?: Battle;
  taxi?: TaxiState;
  pup?: PupState;
  race?: RaceState;
  /** Breakthrough: the stage (vehicle, monsters, items, your shots). */
  breakthrough?: BreakState;
  /** Survival: your vehicle tier, gun, specials, boosts and items. */
  arsenal?: Arsenal;
  /** Destroy the HQ: its outposts, headquarters and alert (with Survival's `arsenal`). */
  raid?: RaidState;
  /** Road shooters (solo quests and Survival). */
  enemies?: EnemyField;
  /** Dash and the chosen skill (Defend the castle, Breakthrough and Survival only). */
  abilities?: Abilities;
};

/** `carry`: Breakthrough's vehicle and upgrades, brought in from the last stage. `skill`: the chosen skill for the fighting quests. */
export type QuestEnv = { map: MapData; index: SpatialIndex; featured: ReadonlySet<string>; level: number; /** Destroy the HQ's own level. */ raidLevel?: number; carry?: Carry; skill?: SkillId; /** Hits count on a body as big as it's drawn in 3D (not the flat map's bigger one). */ trueSize?: boolean };
export type ArriveEffect = { resetMood?: boolean; newChaosWindowSec?: number };
export type QuestResult = { success: boolean; stars: 0 | 1 | 2 | 3; coins: number; lines: string[]; factPoiId?: string; chain?: number };

/** Per-frame input for quest logic. `crashed`: a crash this frame (the one that costs time). */
/** `shot`: a shooter hit you this frame. */
/** `special`: SPECIAL tapped this frame; `swap`: SPECIAL held to switch the loaded special (Survival). */
export type TickCtx = { pos: Vec2; heading: number; fire: boolean; speed: number; crashed: boolean; shot?: boolean; special?: boolean; swap?: boolean };

export interface QuestDef {
  kind: QuestKind;
  start(env: QuestEnv, seed: number): { quest: QuestState; start: Vec2 };
  onArrive(q: QuestState, stop: Stop, env: QuestEnv, ctx: { pos: Vec2; packageMood: number }): ArriveEffect;
  result(q: QuestState, packageMood: number): QuestResult;
  /** `timer` replaces the countdown seconds at the top (a race counts up). */
  hud(q: QuestState): { task: string; badge?: string; timer?: string };
  /** Quests that bring their own trouble (fight) skip traffic/ducks/cats. */
  noChaos?: boolean;
  /** While true (e.g. a countdown) the vehicle, chaos and clock are frozen; tick still runs. */
  holding?(q: QuestState): boolean;
  /** The vehicle is held in place (a webbed tank) while everything else runs. */
  stuck?(q: QuestState): boolean;
  /** Dashing breaks you free of whatever held you. */
  unstick?(q: QuestState): void;
  /** Crashes and chaos cost no seconds (races time real driving). */
  noTimePenalties?: boolean;
  /** Driving changes for this quest (multiplied with the weather's). */
  mods?(q: QuestState): { speedMul: number; grip: number; /** You're flying; `glide`: by itself, to there. */ air?: boolean; glide?: Vec2 | null; /** How it flies. */ fly?: { cruise?: number; turn?: number; accel?: number }; hover?: boolean };
  /** Arriving anywhere doesn't count yet. */
  locked?(q: QuestState): boolean;
  /** Stop radius in metres (default ARRIVE_M). */
  arriveM?: number;
  /** Per-frame logic for quests with moving things (fight). `fire` = Space / FIRE pressed this frame. */
  tick?(q: QuestState, dt: number, env: QuestEnv, ctx: TickCtx): void;
}
