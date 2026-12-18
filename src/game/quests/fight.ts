import { nearestRoadPoint, surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import { createRng, pick, type Rng } from '../rng';
import { STRINGS } from '../../strings';
import { dist, takeRng } from './common';
import { nearestNode, roadGraph, stepOnRoads, stepToward } from './roadGraph';
import type { Castle, Monster, MonsterKind, QuestDef, QuestEnv, QuestState } from './types';

/** Monster mayhem: defend the castle through 4 waves of cartoon monsters in 5 minutes. Tougher monsters need a better blaster. */
export const FIGHT_TIME_SEC = 300;
export const HEARTS = 3;
export const FIRE_COOLDOWN_SEC = 0.25;
/** The tank's barrel tip, ahead of its centre: shots start there. */
export const MUZZLE_M = 6;
/** The castle: monsters appear 150–300 m from it and head for its nearest side; one reaching the wall (WALL_M past its radius) breaks in and loses the map. */
export const SAFE_SPAWN_MIN_M = 150, SAFE_SPAWN_MAX_M = 300, WALL_M = 6;
/** The castle fills a city block: radius 18–45 m, never over a road, with streets on 3+ sides. */
export const CASTLE_MIN_R = 18, CASTLE_MAX_R = 45;
/** Street nodes this far past the castle's radius are its "sides" monsters aim for. */
const GATE_M = 25, ROAD_CLEAR_M = 6, FALLBACK_R = 10;
/** Monsters this close to you forget the castle and come for you instead. */
export const CHASE_M = 30;
/** Weapon power-ups along the street. */
export const MAX_WEAPON = 4, MAX_ITEMS = 3, ITEM_LIFE_SEC = 30, ITEM_MIN_M = 40, ITEM_MAX_M = 200;
const ITEM_EVERY_SEC = 8, PICKUP_R = 4, MAX_DROPPED_ITEMS = 3;
/** Goo blobs per shot at each blaster level. */
export const SHOTS_AT: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3 };
const SPREAD = 0.14, BIG_HIT_BONUS = 1.2;
/** Level 2+ fires faster. */
export const cooldownFor = (weapon: number) => (weapon >= 2 ? 0.15 : FIRE_COOLDOWN_SEC);

/** tier = blaster level needed to hurt it; size scales its drawing and hit/touch radius. */
export const MONSTERS: Record<MonsterKind, { tier: number; hp: number; speed: number; size: number }> = {
  slime: { tier: 1, hp: 1, speed: 2.5, size: 1 },
  ghost: { tier: 1, hp: 1, speed: 4.5, size: 1 },
  zombie: { tier: 2, hp: 3, speed: 2.2, size: 1 },
  brute: { tier: 3, hp: 6, speed: 1.8, size: 1.4 },
  king: { tier: 4, hp: 25, speed: 1.6, size: 2.4 },
};
export const WAVES: { count: number; kinds: MonsterKind[]; boss?: MonsterKind }[] = [
  { count: 6, kinds: ['slime'] },
  { count: 8, kinds: ['slime', 'ghost', 'zombie'] },
  { count: 8, kinds: ['zombie', 'brute'] },
  { count: 5, kinds: ['zombie'], boss: 'king' },
];
const START_MONSTERS = 3, MAX_ALIVE = 8, SPAWN_EVERY_SEC = 1.5, WAVE_BREAK_SEC = 3;
const SHOT_SPEED = 40, SHOT_RANGE_M = 60, HIT_R = 3.2, TOUCH_R = 3, INVULN_SEC = 1, POOF_SEC = 0.5;
const ZAP_COINS = 3, CLEAR_COINS = 50;

const solid = (env: QuestEnv, p: Vec2) => { const s = surfaceAt(env.index, p); return s === 'building' || s === 'water'; };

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

function spawnMonster(q: QuestState, env: QuestEnv, rng: Rng, kind: MonsterKind) {
  const p = spawnSpot(env, rng, q.fight!.castle.pos, SAFE_SPAWN_MIN_M, SAFE_SPAWN_MAX_M);
  if (!p) return false;
  const f = q.fight!;
  f.monsters.push({ id: f.nextId++, kind, pos: p, hp: MONSTERS[kind].hp, next: nearestNode(roadGraph(env.map), p) });
  return true;
}

/** Next monster for the current wave: the boss comes first in a boss wave. */
function nextKind(q: QuestState, rng: Rng): MonsterKind {
  const f = q.fight!, w = WAVES[f.wave];
  if (w.boss && f.toSpawn === w.count + 1) return w.boss;
  return pick(rng, w.kinds);
}
const waveTotal = (i: number) => WAVES[i].count + (WAVES[i].boss ? 1 : 0);

export const fight: QuestDef = {
  kind: 'fight',
  noChaos: true,
  start(env, seed) {
    const rng = createRng(seed);
    const castle = chooseCastle(env, rng);
    const start = { ...roadGraph(env.map).nodes[castle.gates[Math.floor(rng() * castle.gates.length)]] };
    const quest: QuestState = {
      kind: 'fight', stops: [], timeLeftSec: FIGHT_TIME_SEC, totalTimeSec: FIGHT_TIME_SEC, over: false,
      seed: Math.floor(rng() * 2 ** 32) >>> 0, counters: { hearts: HEARTS, zaps: 0, weapon: 1 },
      fight: {
        monsters: [], shots: [], poofs: [], items: [], itemInSec: ITEM_EVERY_SEC, castle,
        wave: 0, toSpawn: waveTotal(0), bannerSec: 2.5,
        spawnInSec: SPAWN_EVERY_SEC, cooldownSec: 0, invulnSec: 0, nextId: 1,
      },
    };
    for (let i = 0; i < START_MONSTERS; i++) if (spawnMonster(quest, env, rng, nextKind(quest, rng))) quest.fight!.toSpawn -= 1;
    return { quest, start };
  },
  onArrive() { return {}; },
  tick(q, dt, env, { pos, heading, fire }) {
    const f = q.fight!;
    f.cooldownSec = Math.max(0, f.cooldownSec - dt);
    f.invulnSec = Math.max(0, f.invulnSec - dt);
    f.bannerSec = Math.max(0, f.bannerSec - dt);
    f.poofs = f.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);

    // Power-ups: fade, get collected by driving over them, and new ones appear along the street.
    f.items = f.items.map(it => ({ ...it, ttl: it.ttl - dt })).filter(it => it.ttl > 0);
    const got = f.items.filter(it => dist(it.pos, pos) <= PICKUP_R);
    if (got.length) {
      f.items = f.items.filter(it => !got.includes(it));
      q.counters.weapon = Math.min(MAX_WEAPON, q.counters.weapon + got.length);
      for (const it of got) f.poofs.push({ pos: { ...it.pos }, ttl: POOF_SEC });
    }
    f.itemInSec -= dt;
    if (f.itemInSec <= 0) {
      f.itemInSec = ITEM_EVERY_SEC;
      if (f.items.length < MAX_ITEMS) {
        const p = spawnSpot(env, takeRng(q), pos, ITEM_MIN_M, ITEM_MAX_M);
        if (p) f.items.push({ id: f.nextId++, pos: p, ttl: ITEM_LIFE_SEC });
      }
    }

    if (fire && f.cooldownSec === 0) {
      const lv = q.counters.weapon;
      const n = SHOTS_AT[lv] ?? 1;
      for (let i = 0; i < n; i++) {
        const a = heading + (i - (n - 1) / 2) * SPREAD;
        const dir = { x: Math.cos(a), y: Math.sin(a) };
        f.shots.push({ pos: { x: pos.x + dir.x * MUZZLE_M, y: pos.y + dir.y * MUZZLE_M }, dir, leftM: SHOT_RANGE_M, big: lv >= MAX_WEAPON, power: lv });
      }
      f.cooldownSec = cooldownFor(lv);
    }

    // Shots fly in ≤ 1 m steps so they can't skip past a monster or through a thin wall.
    const zap = (m: Monster) => {
      f.monsters = f.monsters.filter(x => x !== m);
      f.poofs.push({ pos: { ...m.pos }, ttl: POOF_SEC });
      q.counters.zaps += 1;
      // Tougher monsters drop a power-up, so the blaster can always catch up with the next wave.
      if (MONSTERS[m.kind].tier >= 2 && f.items.length < MAX_ITEMS + MAX_DROPPED_ITEMS) f.items.push({ id: f.nextId++, pos: { ...m.pos }, ttl: ITEM_LIFE_SEC });
    };
    f.shots = f.shots.filter(s => {
      let travel = Math.min(SHOT_SPEED * dt, s.leftM);
      s.leftM -= travel;
      while (travel > 0) {
        const st = Math.min(1, travel); travel -= st;
        s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st };
        if (solid(env, s.pos)) return false;
        const hit = f.monsters.find(m => dist(m.pos, s.pos) <= HIT_R * MONSTERS[m.kind].size + (s.big ? BIG_HIT_BONUS : 0));
        if (hit) {
          if (s.power >= MONSTERS[hit.kind].tier) { hit.hp -= 1; if (hit.hp <= 0) zap(hit); }
          else f.poofs.push({ pos: { ...s.pos }, ttl: POOF_SEC, bonk: true });   // too tough for this blaster
          return false;
        }
      }
      return s.leftM > 0;
    });

    const g = roadGraph(env.map);
    const c = f.castle;
    for (const m of f.monsters) {
      const speed = MONSTERS[m.kind].speed;
      if (dist(m.pos, pos) <= CHASE_M) stepOnRoads(g, m, pos, speed, dt);
      else if (c.gates.length) stepToward(g, m, c.gates, c.pos, speed, dt);   // to the nearest side, then at the wall
      else stepOnRoads(g, m, c.pos, speed, dt);
    }
    if (f.monsters.some(m => dist(m.pos, c.pos) <= c.r + WALL_M)) { q.over = 'overrun'; return; }
    const touching = f.monsters.find(m => dist(m.pos, pos) <= TOUCH_R * MONSTERS[m.kind].size);
    if (touching && f.invulnSec === 0) {
      f.monsters = f.monsters.filter(x => x !== touching);
      f.poofs.push({ pos: { ...touching.pos }, ttl: POOF_SEC });
      q.counters.hearts -= 1;
      q.counters.weapon = Math.max(1, q.counters.weapon - 1);   // a hit also knocks your blaster down a level
      f.invulnSec = INVULN_SEC;
      if (q.counters.hearts <= 0) { q.over = 'defeated'; return; }
    }

    // Waves: release this wave's monsters a few at a time; when it's cleared, the next one comes.
    if (f.toSpawn === 0 && f.monsters.length === 0) {
      if (f.wave === WAVES.length - 1) { q.over = 'complete'; return; }
      f.wave += 1; f.toSpawn = waveTotal(f.wave); f.spawnInSec = WAVE_BREAK_SEC; f.bannerSec = 2.5;
    }
    f.spawnInSec -= dt;
    if (f.spawnInSec <= 0 && f.toSpawn > 0) {
      f.spawnInSec = SPAWN_EVERY_SEC;
      if (f.monsters.length < MAX_ALIVE) {
        const rng = takeRng(q);
        if (spawnMonster(q, env, rng, nextKind(q, rng))) f.toSpawn -= 1;
      }
    }
  },
  result(q) {
    const zaps = q.counters.zaps, f = q.fight!;
    if (q.over === 'complete') {
      const ratio = q.timeLeftSec / q.totalTimeSec;
      return { success: true, stars: ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1, coins: ZAP_COINS * zaps + CLEAR_COINS, lines: [STRINGS.mapCleared, STRINGS.fightZapped(zaps)] };
    }
    const why = q.over === 'defeated' ? STRINGS.knockedOut : q.over === 'overrun' ? STRINGS.overrun : STRINGS.timesUp;
    return { success: false, stars: 0, coins: ZAP_COINS * zaps, lines: [why, STRINGS.fightWaveReached(f.wave + 1, WAVES.length)] };
  },
  hud(q) {
    return { task: STRINGS.fightWave(q.fight!.wave + 1, WAVES.length), badge: STRINGS.fightBadge(q.counters.zaps, q.counters.hearts, q.counters.weapon) };
  },
};
