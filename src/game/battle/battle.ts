import { distToHull, HULL, hullAt, monsterTouches, type BodySize } from '../hull';
import { BODY } from '../ride';
import { ABILITY, chasesDecoy, dashTouch, dashing, deflecting, hitDecoy, noteStopped, throwBack, touchDecoy, type Abilities } from '../abilities';

import { nearestRoadPoint, surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { createRng, pick, type Rng } from '../rng';
import { dist, takeRng } from '../quests/common';
import { nearestNode, roadGraph, stepOnRoads, stepToward } from '../quests/roadGraph';
import { SKY } from '../skyMonsters';
import type { Castle, Monster, MonsterKind, QuestEnv, SkyMonsterKind } from '../quests/types';
import { pushFx } from '../fx';
import { armourStops, chainBlast, splitInto, stepFuse, turnBeetle, mourn, outOfReach, roomForMonster, stepBrew, stepMole, stunned } from '../monsterTricks';
import { goldenAt } from '../looks';
import { NEW } from '../newEnemies';
import { MAX_SPEED } from '../vehicle';
import type { Battle, BattleMode, BattlePlayer, PlayerInput, Puddle, Role, Web } from './types';

/**
 * Monster mayhem's rules for any number of players: defend the castle through 4 waves of cartoon monsters in 5 minutes.
 * Tougher monsters need a better blaster. Pure and plain-data: the host runs it for everyone; solo fight runs it for one.
 */
export const FIGHT_TIME_SEC = 300;
export const HEARTS = 3;
export const FIRE_COOLDOWN_SEC = 0.25;
/** The tank's barrel tip, ahead of its centre: shots start there. */
export const MUZZLE_M = 6;
/** The castle: monsters appear 80–160 m from it and head for its nearest side; one reaching the wall (WALL_M past its radius) breaks in. */
export const SAFE_SPAWN_MIN_M = 80, SAFE_SPAWN_MAX_M = 160, WALL_M = 6;
/** The castle fills a city block: radius 18–45 m, never over a road, with streets on 3+ sides. */
export const CASTLE_MIN_R = 18, CASTLE_MAX_R = 45;
/** Street nodes this far past the castle's radius are its "sides" monsters aim for (and where tanks start). */
const GATE_M = 25, ROAD_CLEAR_M = 6, FALLBACK_R = 10;
/** Monsters this close to a tank forget the castle and come for it instead. */
export const CHASE_M = 30;
/** Weapon power-ups along the street. */
export const MAX_WEAPON = 4, MAX_ITEMS = 3, ITEM_LIFE_SEC = 30, ITEM_MIN_M = 40, ITEM_MAX_M = 200;
const ITEM_EVERY_SEC = 8, PICKUP_R = 4, MAX_DROPPED_ITEMS = 3;
/** Goo blobs per shot at each blaster level. */
export const SHOTS_AT: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3 };
const SPREAD = 0.14, BIG_HIT_BONUS = 1.2;
/** Level 2+ fires faster. */
export const cooldownFor = (weapon: number) => (weapon >= 2 ? 0.15 : FIRE_COOLDOWN_SEC);
/** Co-op: a tank out of hearts comes back at the castle after this long, with full hearts and blaster 1. */
export const RESPAWN_DEFENDER_SEC = 5;

/** Versus: attackers drive cartoon monsters (the kinds are only looks); the driving speed cap is applied by the client. */
export const ATTACKER_SPEED = 11, ATTACKER_HP = 3, ATTACKER_RESPAWN_SEC = 3, SQUASH_COOLDOWN_SEC = 2, BREAK_INS_TO_WIN = 3;
export const ATTACKER_LOOKS: MonsterKind[] = ['zombie', 'brute', 'ghost', 'slime', 'bat', 'frog', 'spider'];
const ATTACKER_MIN_M = 120, ATTACKER_MAX_M = 200, SQUASH_R = 3.5;

/**
 * Attacker skills, one per look, on the action button; each recharges for SKILL_COOLDOWN_SEC.
 * roar: tanks within ROAR_M can't fire for STUN_SEC. charge: CHARGE_SEC at CHARGE_SPEED_MUL, and a squash costs 2 hearts.
 * vanish: goo passes through for VANISH_SEC. goo: a PUDDLE_R puddle for PUDDLE_SEC that halves tank speed.
 * fly: FLY_SEC over buildings and water. jump: a JUMP_M leap over anything that squashes a tank it lands by. web: a web shot ahead.
 */
export type Skill = 'roar' | 'charge' | 'vanish' | 'goo' | 'fly' | 'jump' | 'web';
export const SKILL_OF: Record<MonsterKind, Skill> = {
  zombie: 'roar', brute: 'charge', ghost: 'vanish', slime: 'goo', king: 'roar', bat: 'fly', frog: 'jump', spider: 'web',
  // Never an attacker's look: here only to complete the list.
  splitter: 'goo', mini: 'goo', boomBug: 'charge', beetle: 'charge', mole: 'charge', witch: 'goo',
  wasp: 'fly', jelly: 'fly', eye: 'fly', gargoyle: 'fly', phoenix: 'fly', dragon: 'fly', serpent: 'fly',
};
export const SKILL_COOLDOWN_SEC = 10, ROAR_M = 25, STUN_SEC = 1.5, CHARGE_SEC = 2.5, CHARGE_SPEED_MUL = 1.6, VANISH_SEC = 3;
export const PUDDLE_R = 8, PUDDLE_SEC = 6, PUDDLE_SPEED_MUL = 0.5, MAX_PUDDLES = 8;
/** Bats fly; frogs hop (computer: HOP_M every HOP_EVERY_SEC; players: JUMP_M), JUMP_SEC in the air, landing within LAND_R of a tank hurts it. */
export const FLY_SEC = 4, HOP_EVERY_SEC = 3, HOP_M = 25, JUMP_M = 30, JUMP_SEC = 0.6, LAND_R = 5;
/** Spiders spit webs (computer: every WEB_EVERY_SEC at a tank within WEB_RANGE_M); a tank a web hits is stuck for STUCK_SEC. */
export const WEB_EVERY_SEC = 6, WEB_RANGE_M = 30, WEB_SPEED = 18, STUCK_SEC = 1.5;
export const WEB_HIT_R = 3;
/** A goal that moves this far is a new one to a frog. */
const LEARN_M = 15;
const MAX_WEBS = 16, LEAP_STEP_M = 5;
/** How long a roar or goo cue shows (they act at once; the cue is only for drawing). */
export const SKILL_CUE_SEC = 0.6;
/** A frog attacker in the middle of its leap. */
export const leaping = (p: BattlePlayer) => skillOf(p) === 'jump' && p.skillSec > 0;
/** A bat attacker in flight: its own client lets it pass over buildings and water. */
export const canFly = (p: BattlePlayer) => skillOf(p) === 'fly' && p.skillSec > 0;
/** A monster in the air (a hopping frog) or under the ground (a Mole): goo misses it and it touches no one. */
export const airborne = outOfReach;

/**
 * Where a leap from `from` along `heading` lands: `maxM` ahead, or shortened in 5 m steps until it's open ground
 * (not a building or water). Null if nothing fits. Shared by computer frogs and frog players.
 */
export function jumpLanding(env: QuestEnv, from: Vec2, heading: number, maxM: number): Vec2 | null {
  for (let m = maxM; m > 1e-6; m -= LEAP_STEP_M) {
    const p = { x: from.x + Math.cos(heading) * m, y: from.y + Math.sin(heading) * m };
    if (!solid(env, p)) return p;
  }
  return null;
}

/** A vanished ghost is drawn this see-through; a monster in the air this much bigger. */
export const VANISH_ALPHA = 0.3, AIR_SCALE = 1.35;

const skillOf = (p: BattlePlayer): Skill | null => (p.role === 'attacker' && p.look ? SKILL_OF[p.look] : null);
/** A brute attacker mid-charge. */
export const charging = (p: BattlePlayer) => skillOf(p) === 'charge' && p.skillSec > 0;
/** A ghost attacker that goo passes through. */
export const vanished = (p: BattlePlayer) => skillOf(p) === 'vanish' && p.skillSec > 0;

/** The client's driving speed for its own player: attackers' monster cap (faster while charging); tanks in goo go at half speed. */
export function driveSpeedMul(me: BattlePlayer, puddles: Puddle[]): number {
  if (me.role === 'attacker') return (ATTACKER_SPEED / MAX_SPEED) * (charging(me) ? CHARGE_SPEED_MUL : 1);
  return puddles.some(pd => dist(pd.pos, me.pos) <= PUDDLE_R) ? PUDDLE_SPEED_MUL : 1;
}

/** tier = blaster level needed to hurt it; size scales its drawing and hit/touch radius. */
export const MONSTERS: Record<MonsterKind, { tier: number; hp: number; speed: number; size: number }> = {
  slime: { tier: 1, hp: 1, speed: 2.5, size: 1 },
  bat: { tier: 1, hp: 1, speed: 4, size: 0.9 },
  frog: { tier: 2, hp: 2, speed: 2.2, size: 1 },
  spider: { tier: 2, hp: 3, speed: 3, size: 1.1 },
  ghost: { tier: 1, hp: 1, speed: 4.5, size: 1 },
  zombie: { tier: 2, hp: 3, speed: 2.2, size: 1 },
  brute: { tier: 3, hp: 6, speed: 1.8, size: 1.4 },
  king: { tier: 4, hp: 25, speed: 1.6, size: 2.4 },
  // Solo fights only (never in a match).
  splitter: { tier: 1, hp: NEW.splitter.hp, speed: NEW.splitter.speed, size: 1.2 },
  mini: { tier: 1, hp: NEW.mini.hp, speed: NEW.mini.speed, size: 0.65 },
  boomBug: { tier: 2, hp: NEW.boomBug.hp, speed: NEW.boomBug.speed, size: 1 },
  mole: { tier: 2, hp: NEW.mole.hp, speed: NEW.mole.speed, size: 1.1 },
  witch: { tier: 2, hp: NEW.witch.hp, speed: NEW.witch.speed, size: 1.1 },
  beetle: { tier: 2, hp: NEW.beetle.hp, speed: NEW.beetle.speed, size: 1.2 },
  // Flight Survival only.
  ...(Object.fromEntries(Object.entries(SKY).map(([k, { tier, hp, speed, size }]) => [k, { tier, hp, speed, size }])) as Record<SkyMonsterKind, { tier: number; hp: number; speed: number; size: number }>),
};
export const WAVES: { count: number; kinds: MonsterKind[]; boss?: MonsterKind }[] = [
  { count: 9, kinds: ['slime', 'bat'] },
  { count: 12, kinds: ['slime', 'ghost', 'zombie', 'frog'] },
  { count: 12, kinds: ['zombie', 'brute', 'spider'] },
  { count: 8, kinds: ['zombie'], boss: 'king' },
];
/** Playing alone, new monsters take some of the places from the second wave on. Matches keep WAVES exactly. */
const SOLO_WAVES: typeof WAVES = WAVES.map((w, i) => ({ ...w, kinds: [...w.kinds, ...(([[], ['splitter'], ['boomBug', 'beetle', 'mole'], ['witch']] as MonsterKind[][])[i] ?? [])] }));
export const wavesFor = (mode: BattleMode): typeof WAVES => (mode === 'solo' ? SOLO_WAVES : WAVES);
const START_MONSTERS = 3, WAVE_BREAK_SEC = 3, BANNER_SEC = 2.5;
/** Shots hit a monster of size 1 this near its middle (m): anywhere on its drawing. */
export const MONSTER_HIT_R = 4.6;
const SHOT_SPEED = 40, SHOT_RANGE_M = 60, INVULN_SEC = 1, POOF_SEC = 0.5;

/** +50% per extra player (co-op wave sizes and the King Slime's hit points). */
const crewScale = (n: number) => 1 + 0.5 * (Math.max(1, n) - 1);
/** Monsters in wave `wave` (boss not counted), rounded up: solo is the base count, co-op grows with players, versus is half of solo. */
export const waveCount = (wave: number, n: number, mode: BattleMode) =>
  mode === 'versus' ? Math.ceil(WAVES[wave].count / 2) : Math.ceil(WAVES[wave].count * crewScale(mode === 'solo' ? 1 : n));
/** At most 10 monsters alive, +4 per extra player, never more than 24. */
export const aliveCap = (n: number) => Math.min(24, 10 + 4 * (Math.max(1, n) - 1));
/** A new monster every 1.5 s ÷ players, never faster than every 0.4 s. */
export const spawnEverySec = (n: number) => Math.max(0.4, 1.5 / Math.max(1, n));
/** Only the boss grows tougher with more players. */
const hpFor = (kind: MonsterKind, n: number) => (kind === 'king' ? Math.ceil(MONSTERS[kind].hp * crewScale(n)) : MONSTERS[kind].hp);

const solid = (env: QuestEnv, p: Vec2) => { const s = surfaceAt(env.index, p); return s === 'building' || s === 'water'; };
const defenders = (b: Battle) => b.players.filter(p => p.role === 'defender');
/** Tanks in play: defenders not knocked out. */
const activeDefenders = (b: Battle) => defenders(b).filter(p => p.respawnSec === 0);
/** Attackers in play: not poofed and waiting to respawn. */
const activeAttackers = (b: Battle) => b.players.filter(p => p.role === 'attacker' && p.respawnSec === 0);
/** How many players the waves are sized for. */
const crewSize = (b: Battle) => (b.mode === 'solo' ? 1 : Math.max(1, defenders(b).length));
const waveTotal = (b: Battle, i: number) => waveCount(i, crewSize(b), b.mode) + (WAVES[i].boss ? 1 : 0);

/** A road node min–max m from `from`, or null. */
function spawnSpot(env: QuestEnv, rng: Rng, from: Vec2, min: number, max: number): Vec2 | null {
  const g = roadGraph(env.map);
  for (let i = 0; i < 200; i++) {
    const p = g.nodes[Math.floor(rng() * g.nodes.length)];
    const dd = dist(p, from);
    if (dd >= min && dd <= max && !solid(env, p)) return { ...p };
  }
  return null;
}

/** A road point 250–400 m from the castle (or the nearest thing to it on a small map). */
export function attackerSpawn(env: QuestEnv, b: Battle, rng: Rng): Vec2 {
  const p = spawnSpot(env, rng, b.castle.pos, ATTACKER_MIN_M, ATTACKER_MAX_M);
  if (p) return p;
  const mid = (ATTACKER_MIN_M + ATTACKER_MAX_M) / 2;
  const off = (n: Vec2) => Math.abs(dist(n, b.castle.pos) - mid);
  const nodes = roadGraph(env.map).nodes;
  return { ...nodes.reduce((a, c) => (off(c) < off(a) ? c : a), nodes[0] ?? b.castle.pos) };
}

const quadrant = (p: Vec2, c: Vec2) => Math.floor((Math.atan2(p.y - c.y, p.x - c.x) + Math.PI) / (Math.PI / 2)) % 4;

/**
 * The castle site: a building deep inside a block near the map's middle, sized to the block (never over a
 * road) with street nodes on 3+ sides. Falls back to a small castle on a road node near the middle.
 */
export function chooseCastle(env: QuestEnv, rng: Rng): Castle {
  const g = roadGraph(env.map);
  const gatesOf = (c: Vec2, r: number) => {
    const out: number[] = [];
    g.nodes.forEach((n, i) => { if (dist(n, c) <= r + GATE_M) out.push(i); });
    return out;
  };
  const centroid = (ring: Vec2[]) => ({ x: ring.reduce((a, p) => a + p.x, 0) / ring.length, y: ring.reduce((a, p) => a + p.y, 0) / ring.length });
  const mid = { x: 0, y: 0 };
  const spots = env.map.areas.filter(a => a.kind === 'building').map(a => centroid(a.ring))
    .sort((a, b) => dist(a, mid) - dist(b, mid));
  const good: Castle[] = [];
  for (const c of spots) {
    if (good.length >= 5) break;
    const r = Math.min(CASTLE_MAX_R, nearestRoadPoint(env.index, c).dist - ROAD_CLEAR_M);
    if (r < CASTLE_MIN_R) continue;
    const gates = gatesOf(c, r);
    if (new Set(gates.map(i => quadrant(g.nodes[i], c))).size < 3) continue;
    if (good.some(o => dist(o.pos, c) < o.r)) continue;      // same block as one we already have
    good.push({ pos: { ...c }, r: Math.round(r), gates });
  }
  if (good.length) return good[Math.floor(rng() * good.length)];
  const n = nearestNode(g, mid);
  return { pos: { ...g.nodes[n] }, r: FALLBACK_R, gates: [n] };
}

function spawnMonster(b: Battle, env: QuestEnv, rng: Rng, kind: MonsterKind) {
  const p = spawnSpot(env, rng, b.castle.pos, SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M);
  if (!p) return false;
  const id = b.nextId++;
  b.monsters.push({ id, kind, pos: p, hp: hpFor(kind, crewSize(b)), next: nearestNode(roadGraph(env.map), p), ...(b.mode === 'solo' && goldenAt(kind, id, p) ? { golden: true as const } : {}) });
  return true;
}

/** Releases the current wave's next monster (the boss first in a boss wave); counts it only if it found a spot. */
function releaseMonster(b: Battle, env: QuestEnv, rng: Rng) {
  const boss = b.bossDue ? WAVES[b.wave].boss : undefined;
  const kind = boss ?? pick(rng, wavesFor(b.mode)[b.wave].kinds);
  if (!spawnMonster(b, env, rng, roomForMonster(b.monsters, kind, b.castle.pos) ? kind : WAVES[b.wave].kinds[0])) return;
  b.toSpawn -= 1;
  if (boss) b.bossDue = false;
}

const newAttacker = (p: BattlePlayer, turn: number, pos: Vec2) => { p.hp = ATTACKER_HP; p.look = ATTACKER_LOOKS[turn % ATTACKER_LOOKS.length]; p.pos = { ...pos }; };
const newPlayer = (p: { id: string; name: string; role: Role }, pos: Vec2): BattlePlayer => ({
  ...p, pos: { ...pos }, heading: 0, hearts: HEARTS, weapon: 1, zaps: 0, cooldownSec: 0, invulnSec: 0, respawnSec: 0,
  breakIns: 0, squashes: 0, squashCooldownSec: 0, hp: 0, look: null, skillCooldownSec: 0, skillSec: 0, stunSec: 0, stuckSec: 0,
});

/** A new battle around a castle: each player starts on a side of it (in turn round the sides), 3 monsters already out. */
export function startBattle(env: QuestEnv, seed: number, mode: BattleMode, players: { id: string; name: string; role: Role }[]): { battle: Battle; starts: Record<string, Vec2> } {
  const rng = createRng(seed);
  const castle = chooseCastle(env, rng);
  const nodes = roadGraph(env.map).nodes;
  const first = Math.floor(rng() * castle.gates.length);
  const starts: Record<string, Vec2> = {};
  players.forEach((p, i) => { starts[p.id] = { ...nodes[castle.gates[(first + i) % castle.gates.length]] }; });
  const n = Math.max(1, players.filter(p => p.role === 'defender').length);
  const battle: Battle = {
    monsters: [], shots: [], poofs: [], items: [], itemInSec: ITEM_EVERY_SEC, castle,
    wave: 0, toSpawn: 0, bannerSec: BANNER_SEC, spawnInSec: spawnEverySec(mode === 'solo' ? 1 : n), nextId: 1,
    mode, players: players.map(p => newPlayer(p, starts[p.id])), breakIns: 0, puddles: [], webs: [], bossDue: !!WAVES[0].boss, over: false,
    timeLeftSec: FIGHT_TIME_SEC, seed: Math.floor(rng() * 2 ** 32) >>> 0,
  };
  battle.players.filter(p => p.role === 'attacker').forEach((p, i) => {
    const spot = attackerSpawn(env, battle, rng);
    newAttacker(p, i, spot); starts[p.id] = { ...spot };
  });
  battle.toSpawn = waveTotal(battle, 0);
  for (let i = 0; i < START_MONSTERS; i++) releaseMonster(battle, env, rng);
  return { battle, starts };
}

/** A player who left: their tank is gone (their goo in flight still lands, for no one). */
export function removePlayer(b: Battle, id: string): void {
  b.players = b.players.filter(p => p.id !== id);
}

/** Poses from this step's inputs; knocked-out players and unknown ids are ignored, missing ones keep their last pose. */
function applyInputs(b: Battle, inputs: Record<string, PlayerInput>) {
  for (const p of b.players) {
    const inp = inputs[p.id];
    if (!inp || p.respawnSec > 0) continue;
    p.pos = { ...inp.pos }; p.heading = inp.heading;
  }
}

/** Knocked-out tanks come back on the castle side nearest where they fell, with full hearts and blaster 1. */
function respawn(b: Battle, env: QuestEnv, p: BattlePlayer) {
  if (p.role === 'attacker') { p.pos = attackerSpawn(env, b, takeRng(b)); p.hp = ATTACKER_HP; p.squashCooldownSec = 0; p.skillSec = 0; p.leapTo = undefined; return; }
  const nodes = roadGraph(env.map).nodes, gates = b.castle.gates;
  const home = gates.length ? gates.map(i => nodes[i]).reduce((a, c) => (dist(c, p.pos) < dist(a, p.pos) ? c : a)) : b.castle.pos;
  p.pos = { ...home }; p.hearts = HEARTS; p.weapon = 1; p.cooldownSec = 0; p.stunSec = 0; p.stuckSec = 0;
}

function tickTimers(b: Battle, dt: number, env: QuestEnv) {
  for (const p of b.players) {
    p.cooldownSec = Math.max(0, p.cooldownSec - dt);
    p.invulnSec = Math.max(0, p.invulnSec - dt);
    p.squashCooldownSec = Math.max(0, p.squashCooldownSec - dt);
    p.skillCooldownSec = Math.max(0, p.skillCooldownSec - dt);
    p.skillSec = Math.max(0, p.skillSec - dt);
    p.stunSec = Math.max(0, p.stunSec - dt);
    p.stuckSec = Math.max(0, p.stuckSec - dt);
    if (p.respawnSec > 0) {
      p.respawnSec = Math.max(0, p.respawnSec - dt);
      if (p.respawnSec === 0) respawn(b, env, p);
    }
  }
  b.bannerSec = Math.max(0, b.bannerSec - dt);
  b.poofs = b.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
  b.puddles = b.puddles.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
}

/** A web leaves `from` heading `heading`. */
export function spit(b: { webs: Web[] }, from: Vec2, heading: number) {
  b.webs.push({ pos: { ...from }, dir: { x: Math.cos(heading), y: Math.sin(heading) }, leftM: WEB_RANGE_M });
  if (b.webs.length > MAX_WEBS) b.webs.splice(0, b.webs.length - MAX_WEBS);
}

/** Webs fly in ≤ 1 m steps until a building or water stops them, (unless `over`: they fly over those), or `caught` says something did. Returns those still flying. */
export function flyWebs(webs: Web[], dt: number, env: QuestEnv, caught: (p: Vec2) => boolean, over = false): Web[] {
  return webs.filter(w => {
    let travel = Math.min(WEB_SPEED * dt, w.leftM);
    w.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      w.pos = { x: w.pos.x + w.dir.x * st, y: w.pos.y + w.dir.y * st };
      if ((!over && solid(env, w.pos)) || caught(w.pos)) return false;
    }
    return w.leftM > 0;
  });
}

/** What a web at `w` does to a vehicle and its decoy: a dash slips through, Deflect stops it, the decoy can catch it. */
export function webCaught(w: Vec2, me: { pos: Vec2; heading: number } | undefined, ab: Abilities | undefined, stick: () => void): boolean {
  if (me && deflecting(ab)) { noteStopped(ab!, me.pos); return true; }
  if (me && !dashing(ab)) { stick(); return true; }
  if (ab?.decoy && bodyWithin(ab.decoy, w, WEB_HIT_R)) { hitDecoy(ab); return true; }
  return false;
}

/** A tank in play a web reaches is stuck. */
function tickWebs(b: Battle, dt: number, env: QuestEnv, ab?: Abilities) {
  b.webs = flyWebs(b.webs, dt, env, w => {
    const hit = activeDefenders(b).find(p => bodyWithin(p, w, WEB_HIT_R));
    return webCaught(w, hit, ab, () => { hit!.stuckSec = STUCK_SEC; });
  });
}

/** Attackers in play who pressed their skill and have it charged use it. */
function useSkills(b: Battle, inputs: Record<string, PlayerInput>, env: QuestEnv) {
  for (const a of activeAttackers(b)) {
    const skill = skillOf(a);
    if (!skill || !inputs[a.id]?.skill || a.skillCooldownSec > 0) continue;
    // A leap needs open ground to land on; with none, nothing happens and the skill stays charged.
    const leapTo = skill === 'jump' ? jumpLanding(env, a.pos, a.heading, JUMP_M) : null;
    if (skill === 'jump' && !leapTo) continue;
    a.skillCooldownSec = SKILL_COOLDOWN_SEC;
    if (skill === 'roar') {
      for (const p of activeDefenders(b)) if (dist(p.pos, a.pos) <= ROAR_M) p.stunSec = STUN_SEC;
      a.skillSec = SKILL_CUE_SEC;
    } else if (skill === 'charge') a.skillSec = CHARGE_SEC;
    else if (skill === 'vanish') a.skillSec = VANISH_SEC;
    else if (skill === 'fly') a.skillSec = FLY_SEC;
    else if (skill === 'jump') { a.skillSec = JUMP_SEC; a.leapTo = leapTo!; }
    else if (skill === 'web') { spit(b, a.pos, a.heading); a.skillSec = SKILL_CUE_SEC; }
    else {
      b.puddles.push({ pos: { ...a.pos }, ttl: PUDDLE_SEC });
      if (b.puddles.length > MAX_PUDDLES) b.puddles.splice(0, b.puddles.length - MAX_PUDDLES);
      a.skillSec = SKILL_CUE_SEC;
    }
  }
}

/** Power-ups fade, go to whoever drives over them, and new ones appear along the street near a tank. */
function tickItems(b: Battle, dt: number, env: QuestEnv) {
  b.items = b.items.map(it => ({ ...it, ttl: it.ttl - dt })).filter(it => it.ttl > 0);
  const tanks = activeDefenders(b);
  for (const p of tanks) {
    const got = b.items.filter(it => dist(it.pos, p.pos) <= PICKUP_R);
    if (!got.length) continue;
    b.items = b.items.filter(it => !got.includes(it));
    p.weapon = Math.min(MAX_WEAPON, p.weapon + got.length);
    for (const it of got) b.poofs.push({ pos: { ...it.pos }, ttl: POOF_SEC });
  }
  b.itemInSec -= dt;
  if (b.itemInSec <= 0) {
    b.itemInSec = ITEM_EVERY_SEC;
    if (b.items.length < MAX_ITEMS) {
      const rng = takeRng(b);
      const near = tanks.length === 0 ? b.castle.pos : tanks.length === 1 ? tanks[0].pos : pick(rng, tanks).pos;
      const p = spawnSpot(env, rng, near, ITEM_MIN_M, ITEM_MAX_M);
      if (p) b.items.push({ id: b.nextId++, pos: p, ttl: ITEM_LIFE_SEC });
    }
  }
}

function fire(b: Battle, p: BattlePlayer) {
  const lv = p.weapon;
  const n = SHOTS_AT[lv] ?? 1;
  for (let i = 0; i < n; i++) {
    const a = p.heading + (i - (n - 1) / 2) * SPREAD;
    const dir = { x: Math.cos(a), y: Math.sin(a) };
    b.shots.push({ pos: { x: p.pos.x + dir.x * MUZZLE_M, y: p.pos.y + dir.y * MUZZLE_M }, dir, leftM: SHOT_RANGE_M, big: lv >= MAX_WEAPON, power: lv, by: p.id });
  }
  p.cooldownSec = cooldownFor(lv);
}

/** A Splitter's small ones never appear closer to the castle's wall than this. */
const SPILL_M = 8;

/** A monster is gone, in a poof (a Splitter's small ones stay behind). */
function poofMonster(b: Battle, m: Monster) {
  b.monsters = b.monsters.filter(x => x !== m);
  b.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC });
  mourn(b.monsters, m);
  for (const x of splitInto(m, () => b.nextId++)) {
    // Right by the wall they spill away from it, so you get a moment to pop them.
    const c = b.castle.pos, r = dist(x.pos, c), out = b.castle.r + WALL_M + SPILL_M;
    if (r < out) x.pos = { x: c.x + ((x.pos.x - c.x) / r) * out, y: c.y + ((x.pos.y - c.y) / r) * out };
    b.monsters.push(x);
  }
}

/** A monster goes poof and counts for whoever fired; tougher ones drop a power-up so blasters can catch up with the next wave. */
function zap(b: Battle, m: Monster, by: string, ab?: Abilities) {
  if (m.kind === 'boomBug') explode(b, m, by, ab); else poofMonster(b, m);
  if (m.back) return;   // one a Swamp witch brought back has already counted
  const shooter = b.players.find(p => p.id === by);
  if (shooter) shooter.zaps += 1;
  if (m.golden || (MONSTERS[m.kind].tier >= 2 && b.items.length < MAX_ITEMS + MAX_DROPPED_ITEMS)) b.items.push({ id: b.nextId++, pos: { ...m.pos }, ttl: ITEM_LIFE_SEC });
}

/**
 * Solo: a Boom bug goes off, with every other one its blast reaches. Other monsters in reach take the damage whatever
 * your blaster level (and count for `by`); a tank in reach loses one heart, unless it's dashing, deflecting or still safe.
 */
function explode(b: Battle, first: Monster, by: string, ab?: Abilities) {
  const { bugs, hurt } = chainBlast(first, b.monsters), reach = NEW.boomBug.blastM;
  // All gone before anything is counted, so none goes off twice.
  for (const m of bugs) { poofMonster(b, m); if (ab) pushFx(ab.fx, { k: 'bugBlast', pos: { ...m.pos } }); }
  const shooter = b.players.find(p => p.id === by);
  if (shooter) shooter.zaps += bugs.length - 1;
  for (const { m, n } of hurt) { m.hp -= n; m.brew = undefined; if (m.hp <= 0) zap(b, m, by, ab); }
  const { decoy } = ab ?? {};
  if (decoy && bugs.some(m => bodyWithin(decoy, m.pos, reach))) touchDecoy(ab!);
  if (dashing(ab)) return;
  for (const p of activeDefenders(b)) {
    if (p.invulnSec > 0 || !bugs.some(m => bodyWithin(p, m.pos, reach))) continue;
    if (deflecting(ab)) noteStopped(ab!, first.pos); else hurtDefender(b, p);
  }
}

/** Poofs an attacker; it respawns far out after a few seconds. */
function poofAttacker(b: Battle, a: BattlePlayer) {
  b.poofs.push({ pos: { ...a.pos }, ttl: POOF_SEC });
  a.respawnSec = ATTACKER_RESPAWN_SEC;
}

/** Any blaster level hurts an attacker; the last hit poofs it and counts as a zap for the shooter. */
function hitAttacker(b: Battle, a: BattlePlayer, by: string) {
  a.hp -= 1;
  if (a.hp > 0) { b.poofs.push({ pos: { ...a.pos }, ttl: POOF_SEC }); return; }
  const shooter = b.players.find(p => p.id === by);
  if (shooter) shooter.zaps += 1;
  poofAttacker(b, a);
}

/** Shots fly in ≤ 1 m steps so they can't skip past a monster or a thin wall; over a rooftop they only hit bats. */
function tickShots(b: Battle, dt: number, env: QuestEnv, ab?: Abilities) {
  b.shots = b.shots.filter(s => {
    let travel = Math.min(SHOT_SPEED * dt, s.leftM);
    s.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st };
      // Goo that reaches a rooftop flies on over it, but from then on it can only hit flying monsters (bats):
      // walking monsters behind a building still have cover.
      if (solid(env, s.pos)) s.high = true;
      const hurt = activeAttackers(b).find(a => !vanished(a) && !leaping(a) && (!s.high || canFly(a)) && dist(a.pos, s.pos) <= MONSTER_HIT_R);
      if (hurt) { hitAttacker(b, hurt, s.by); return false; }
      const hit = b.monsters.find(m => !airborne(m) && (!s.high || m.kind === 'bat') && dist(m.pos, s.pos) <= MONSTER_HIT_R * MONSTERS[m.kind].size + (s.big ? BIG_HIT_BONUS : 0));
      if (hit) {
        if (s.power >= MONSTERS[hit.kind].tier) {
          if (armourStops(hit, s.dir)) { if (ab) pushFx(ab.fx, { k: 'clonk', pos: { ...s.pos } }); }
          else { hit.hp -= 1; if (hit.brew) hit.brew = undefined; if (hit.hp <= 0) zap(b, hit, s.by, ab); }
        } else b.poofs.push({ pos: { ...s.pos }, ttl: POOF_SEC, bonk: true });   // too tough for this blaster
        return false;
      }
    }
    return s.leftM > 0;
  });
}

/**
 * Each monster chases the nearest tank within CHASE_M, otherwise heads for the castle's nearest side, then the wall.
 * Bats fly straight there over anything; frogs hop every few seconds; spiders spit webs at tanks in range.
 * Solo: a decoy in reach beats any tank, and monsters an EMP caught don't move.
 */
function moveMonsters(b: Battle, dt: number, env: QuestEnv, ab?: Abilities) {
  const g = roadGraph(env.map), c = b.castle, tanks = activeDefenders(b);
  for (const m of [...b.monsters]) {
    if (!b.monsters.includes(m)) continue;   // a blast got it earlier in this step
    if (m.harmlessSec) m.harmlessSec = Math.max(0, m.harmlessSec - dt);
    if (m.stunSec) { stunned(m, p => !solid(env, p)); m.stunSec = Math.max(0, m.stunSec - dt); continue; }
    const speed = MONSTERS[m.kind].speed, bait = chasesDecoy(ab, m.pos);
    let prey: { pos: Vec2 } | null = bait && { pos: bait };
    if (!bait) for (const p of tanks) if (dist(m.pos, p.pos) <= CHASE_M && (!prey || dist(m.pos, p.pos) < dist(m.pos, prey.pos))) prey = p;
    if (m.hop) { flyHop(b, m, dt, env, ab); continue; }
    if (m.kind === 'beetle' || m.kind === 'boomBug') {
      const at = prey?.pos ?? tanks[0]?.pos;
      if (at) turnBeetle(m, at, dt);
      if (at && stepFuse(m, dt, at)) { explode(b, m, b.players[0].id, ab); if (b.over !== false) return; continue; }
    }
    if (m.kind === 'mole') { digs(b, m, dt, env, prey?.pos, ab); if (b.over !== false) return; continue; }
    if (m.kind === 'witch') {
      // Behind the others, a little way from the wall; on its own it comes to the castle like anyone else.
      const again = stepBrew(m, dt, () => b.nextId++), alone = b.toSpawn === 0 && b.monsters.every(x => x.kind === 'witch');
      if (again) { b.monsters.push(again); if (ab) pushFx(ab.fx, { k: 'brewed', pos: { ...again.pos } }); }
      if (m.brew || (!alone && dist(m.pos, c.pos) <= c.r + WALL_M + NEW.witch.keepM)) continue;
      prey = null;
    }
    if (m.kind === 'bat') { flyStraight(m, prey ? prey.pos : c.pos, speed * dt); continue; }
    if (m.kind === 'frog' && takeOff(m, prey ? prey.pos : c.pos, dt, env, !!ab)) continue;
    if (m.kind === 'spider') {
      m.cd = Math.max(0, (m.cd ?? WEB_EVERY_SEC) - dt);
      const near = bait ? { pos: bait } : tanks.filter(p => dist(p.pos, m.pos) <= WEB_RANGE_M).sort((a, z) => dist(a.pos, m.pos) - dist(z.pos, m.pos))[0];
      if (m.cd === 0 && near) { spit(b, m.pos, Math.atan2(near.pos.y - m.pos.y, near.pos.x - m.pos.x)); m.cd = WEB_EVERY_SEC; }
    }
    if (prey) stepOnRoads(g, m, prey.pos, speed, dt);
    else if (c.gates.length) stepToward(g, m, c.gates, c.pos, speed, dt);
    else stepOnRoads(g, m, c.pos, speed, dt);
  }
}

/** A Mole on its way to a tank, or to the castle by way of the street beside it, where it comes up a last time. */
function digs(b: Battle, m: Monster, dt: number, env: QuestEnv, prey: Vec2 | undefined, ab?: Abilities) {
  const c = b.castle, nodes = roadGraph(env.map).nodes, r = c.r + WALL_M, was = m.dig?.state;
  const gate = m.dig?.last || !c.gates.length ? c.pos : c.gates.map(i => nodes[i]).reduce((a, p) => (dist(p, m.pos) < dist(a, m.pos) ? p : a));
  const out = stepMole(m, dt, prey ?? gate, MONSTERS.mole.speed, p => !solid(env, p), { pos: c.pos, r, lured: !!prey });
  if (ab && m.dig!.state === 'rise' && was !== 'rise') pushFx(ab.fx, { k: 'rumble', pos: { ...m.pos } });
  if (!out) return;
  if (ab) pushFx(ab.fx, { k: 'burstOut', pos: { ...m.pos } });
  if (ab?.decoy && bodyWithin(ab.decoy, m.pos, NEW.mole.burstM)) touchDecoy(ab);
  const victim = activeDefenders(b).find(p => p.invulnSec === 0 && bodyWithin(p, m.pos, NEW.mole.burstM));
  if (!victim || dashing(ab)) return;
  if (deflecting(ab)) shove(b, env, ab!, m, victim.pos); else hurtDefender(b, victim);
}

/** Straight at `goal`, over anything, at most `step` m. */
function flyStraight(m: Monster, goal: Vec2, step: number) {
  const dd = dist(m.pos, goal), st = Math.min(step, dd);
  if (dd > 1e-9) m.pos = { x: m.pos.x + ((goal.x - m.pos.x) / dd) * st, y: m.pos.y + ((goal.y - m.pos.y) / dd) * st };
}

/**
 * A frog on the ground leaps towards `goal` every few seconds, if there's room to land. True: it's off. `learns`:
 * it doesn't leap again to somewhere no nearer than its last landing while its goal stays put, or it could walk back round a block and leap over it for ever.
 */
export function takeOff(m: Monster, goal: Vec2, dt: number, env: QuestEnv, learns = false): boolean {
  m.cd = (m.cd ?? HOP_EVERY_SEC) - dt;
  if (m.cd > 0) return false;
  m.cd = HOP_EVERY_SEC;
  const far = Math.min(HOP_M, dist(m.pos, goal));
  const to = far >= LEAP_STEP_M ? jumpLanding(env, m.pos, Math.atan2(goal.y - m.pos.y, goal.x - m.pos.x), far) : null;
  if (to && learns) {
    const l = m.leapt, left = dist(to, goal);
    if (l && dist(l.goal, goal) < LEARN_M && left > l.leftM - 1 && left > LAND_R) return false;
    m.leapt = { goal: { ...goal }, leftM: left };
  }
  if (to) m.hop = { from: { ...m.pos }, to, leftSec: JUMP_SEC };
  return !!to;
}

/** A frog in the air moves along its hop. True: it has just landed. */
export function flyOn(m: Monster, dt: number): boolean {
  const h = m.hop!;
  h.leftSec -= dt;
  const k = Math.min(1, 1 - h.leftSec / JUMP_SEC);
  m.pos = { x: h.from.x + (h.to.x - h.from.x) * k, y: h.from.y + (h.to.y - h.from.y) * k };
  if (h.leftSec > 0) return false;
  m.pos = { ...h.to }; m.hop = undefined; m.next = -1;
  return true;
}

/** A frog landing within LAND_R of a tank hurts the tank and poofs. */
function flyHop(b: Battle, m: Monster, dt: number, env: QuestEnv, ab?: Abilities) {
  if (!flyOn(m, dt)) return;
  const victim = activeDefenders(b).find(p => p.invulnSec === 0 && bodyWithin(p, m.pos, LAND_R));
  if (!victim || dashing(ab)) return;
  if (deflecting(ab)) { shove(b, env, ab!, m, victim.pos); return; }
  b.monsters = b.monsters.filter(x => x !== m);
  b.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC });
  hurtDefender(b, victim);
}

/**
 * `x` reaches tank `p` within `reach` m — measured from its body (reach to the side is unchanged; the nose and
 * tail reach further, as drawn).
 */
export const bodyWithin = (p: { pos: Vec2; heading: number; body?: BodySize }, x: Vec2, reach: number) => distToHull(x, hullAt(p.pos, p.heading, p.body)) <= Math.max(0.5, reach - HULL.r);

/** Within this of the wall, Deflect never throws a monster any closer to the castle. */
const SHOVE_CARE_M = 25;

/** Solo: Deflect throws a monster away from `from`, never into a building (bats fly over) or toward a castle close by. */
function shove(b: Battle, env: QuestEnv, ab: Abilities, m: Monster, from: Vec2) {
  const c = b.castle.pos, start = dist(m.pos, c), care = start < b.castle.r + WALL_M + SHOVE_CARE_M;
  throwBack(m, from, p => (m.kind !== 'bat' && solid(env, p)) || (care && dist(p, c) < start));
  noteStopped(ab, m.pos);
}

/** Solo: what a dash or Deflect does to the monsters touching the tank (true: they can't hurt it), and the decoy's bumps. */
function abilityTouches(b: Battle, env: QuestEnv, ab: Abilities): boolean {
  const me = b.players[0], touches = (m: Monster, pos: Vec2, heading: number, size?: BodySize) => !airborne(m) && monsterTouches(m.pos, MONSTERS[m.kind].size, hullAt(pos, heading, size));
  const { decoy } = ab, bumping = decoy ? b.monsters.filter(m => touches(m, decoy.pos, decoy.heading)) : [], bug = bumping.find(m => m.kind === 'boomBug');
  if (bug) explode(b, bug, b.players[0].id, ab); else if (bumping.length) touchDecoy(ab);
  if (!dashing(ab) && !deflecting(ab)) return false;
  for (const m of b.monsters.filter(x => touches(x, me.pos, me.heading, me.body))) {
    if (!dashing(ab)) { shove(b, env, ab, m, me.pos); continue; }
    if (!b.monsters.includes(m) || !dashTouch(ab, `m${m.id}`)) continue;
    m.hp -= ABILITY.dash.damage; m.brew = undefined;   // however tough it is
    if (m.hp <= 0) zap(b, m, me.id, ab);
  }
  return true;
}

/** A monster touching a tank poofs; the tank loses a heart and a blaster level. Out of hearts: solo ends, co-op knocks the tank out. */
function touchTanks(b: Battle, env: QuestEnv, ab?: Abilities) {
  if (ab && abilityTouches(b, env, ab)) return;
  for (const p of activeDefenders(b)) {
    // Anywhere on the tank's body, like a shot.
    const body = hullAt(p.pos, p.heading, p.body);
    const all = b.monsters.filter(m => !airborne(m) && !m.harmlessSec && m.kind !== 'mole' && m.kind !== 'witch' && monsterTouches(m.pos, MONSTERS[m.kind].size, body));
    const bug = all.find(m => m.kind === 'boomBug');
    if (bug) { explode(b, bug, b.players[0].id, ab); if (b.over !== false) return; continue; }
    const touching = all[0];
    if (!touching || p.invulnSec > 0) continue;
    poofMonster(b, touching);
    hurtDefender(b, p);
    if (b.over !== false) return;
  }
}

/** A defender loses `hearts` hearts and a blaster level to a hit; out of hearts: solo ends, otherwise the tank is knocked out (once). */
function hurtDefender(b: Battle, p: BattlePlayer, hearts = 1) {
  p.hearts = Math.max(0, p.hearts - hearts);
  p.weapon = Math.max(1, p.weapon - 1);
  p.invulnSec = INVULN_SEC;
  if (p.hearts > 0) return;
  if (b.mode === 'solo') { b.over = 'defeated'; return; }
  p.respawnSec = RESPAWN_DEFENDER_SEC;
  b.poofs.push({ pos: { ...p.pos }, ttl: POOF_SEC });
}

/** An attacker touching an unprotected tank squashes it (a charging brute: 2 hearts), then can't squash again for a while. */
function squashTanks(b: Battle) {
  for (const a of activeAttackers(b)) {
    if (a.squashCooldownSec > 0 || leaping(a)) continue;
    const victim = activeDefenders(b).find(p => p.invulnSec === 0 && bodyWithin(p, a.pos, SQUASH_R));
    if (!victim) continue;
    a.squashes += 1; a.squashCooldownSec = SQUASH_COOLDOWN_SEC;
    hurtDefender(b, victim, charging(a) ? 2 : 1);
  }
}

/** A frog attacker that has just come down squashes an unprotected tank within LAND_R. */
function landFrogs(b: Battle, wereLeaping: Set<BattlePlayer>) {
  for (const a of wereLeaping) {
    if (leaping(a) || a.respawnSec > 0) continue;
    // Land where the host worked out at take-off: a guest's pose reaches us a round trip late.
    if (a.leapTo) { a.pos = { ...a.leapTo }; a.leapTo = undefined; }
    const victim = activeDefenders(b).find(p => p.invulnSec === 0 && bodyWithin(p, a.pos, LAND_R));
    if (!victim) continue;
    a.squashes += 1; a.squashCooldownSec = SQUASH_COOLDOWN_SEC;
    hurtDefender(b, victim);
  }
}

/** Attackers touching the castle wall break in (and poof); in versus, so do AI monsters (they just vanish). */
function checkBreakIns(b: Battle) {
  const wall = b.castle.r + WALL_M;
  for (const a of activeAttackers(b)) {
    if (dist(a.pos, b.castle.pos) > wall) continue;
    a.breakIns += 1; b.breakIns += 1; poofAttacker(b, a);
  }
  const through = b.monsters.filter(m => dist(m.pos, b.castle.pos) <= wall);
  for (const m of through) b.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC });
  b.monsters = b.monsters.filter(m => !through.includes(m));
  b.breakIns += through.length;
  if (b.breakIns >= BREAK_INS_TO_WIN) b.over = 'attackersWin';
}

/** Waves: release this wave's monsters a few at a time; when it's cleared, the next one comes (the last one wins). */
function tickWaves(b: Battle, dt: number, env: QuestEnv) {
  if (b.toSpawn === 0 && b.monsters.length === 0) {
    if (b.mode !== 'versus' && b.wave === WAVES.length - 1) { b.over = 'complete'; return; }
    b.wave = (b.wave + 1) % WAVES.length;   // versus starts over (boss included) until time runs out
    b.toSpawn = waveTotal(b, b.wave); b.bossDue = !!WAVES[b.wave].boss; b.spawnInSec = WAVE_BREAK_SEC; b.bannerSec = BANNER_SEC;
  }
  b.spawnInSec -= dt;
  if (b.spawnInSec <= 0 && b.toSpawn > 0) {
    b.spawnInSec = spawnEverySec(crewSize(b));
    if (b.monsters.length < aliveCap(crewSize(b))) {
      releaseMonster(b, env, takeRng(b));
    }
  }
}

/**
 * One step of the battle for everyone. Players without an input this step keep their last pose.
 * `ab`: the solo player's dash and skill; matches never pass it, so nothing about them changes.
 */
export function stepBattle(b: Battle, dt: number, env: QuestEnv, inputs: Record<string, PlayerInput>, ab?: Abilities): void {
  if (b.over !== false) return;
  applyInputs(b, inputs);
  for (const p of b.players) if (env.trueSize) p.body = BODY.tank; else delete p.body;
  const wereLeaping = new Set(b.players.filter(leaping));
  tickTimers(b, dt, env);
  landFrogs(b, wereLeaping);
  if (b.over !== false) return;
  useSkills(b, inputs, env);
  tickItems(b, dt, env);
  for (const p of activeDefenders(b)) if (inputs[p.id]?.fire && p.cooldownSec === 0 && p.stunSec === 0) fire(b, p);
  tickShots(b, dt, env, ab);
  if (b.over !== false) return;
  tickWebs(b, dt, env, ab);
  moveMonsters(b, dt, env, ab);
  if (b.over !== false) return;
  if (b.mode === 'versus') {
    squashTanks(b);
    checkBreakIns(b);
  } else if (b.monsters.some(m => dist(m.pos, b.castle.pos) <= b.castle.r + WALL_M)) { b.over = 'overrun'; return; }
  if (b.over !== false) return;
  touchTanks(b, env, ab);
  if (b.over !== false) return;
  tickWaves(b, dt, env);
  if (b.over !== false || b.mode === 'solo') return;   // solo: the run loop owns the clock
  b.timeLeftSec = Math.max(0, b.timeLeftSec - dt);
  if (b.timeLeftSec <= 0) b.over = b.mode === 'versus' ? 'defendersWin' : 'timeout';
}
