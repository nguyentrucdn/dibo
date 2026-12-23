import { distToHull, hullAt, monsterTouches } from './hull';
import { ABILITY, DASH_REACH_M, chasesDecoy, dashTouch, dashing, deflecting, noteStopped, stepBounces, throwBack, touchDecoy, type Abilities } from './abilities';
import { pushFx, type Fx } from './fx';
import type { MapData, Vec2 } from '../map/types';
import { MONSTERS, SHOTS_AT, cooldownFor } from './battle/battle';
import { HIT_INVULN_SEC, KEEP_NEAR_M, LEFT_BEHIND_M, addEnemy, keepNear, kindsForLevel, newField, roadsideSpot, spotAhead, START_GRACE_SEC, type Enemy, type EnemyField, type EnemyKind } from './enemies';
import { createRng, type Rng } from './rng';
import { mainNetwork, nearestMainNode, roadGraph, stepOnRoads, type RoadGraph } from './quests/roadGraph';
import type { Monster, MonsterKind, Poof, QuestEnv } from './quests/types';
import { VEHICLES, crushes, type VehicleId } from './vehicles';
import { surfaceAt } from '../map/spatial';

/**
 * Breakthrough: get from one side of the city to the flag on the other, through road shooters and monsters. You
 * shoot both; items along the way repair and upgrade your vehicle. Plain data, stepped by `stepBreakthrough`.
 */
export type ItemKind = 'repair' | 'blaster' | 'engine' | 'shield';
export type BItem = { id: number; kind: ItemKind; pos: Vec2 };
/** A monster that sleeps until you come close (`awake`), and can be slowed by the ice-cream van (`frozenSec`). */
export type BMonster = Monster & { awake: boolean; frozenSec: number };
export type BShot = { pos: Vec2; dir: Vec2; leftM: number; power: number; big: boolean; flownM: number };

/** What carries over from one stage to the next. */
export type Carry = { vehicle: VehicleId; stage: number; hearts: number; weapon: number; engine: number; shield: number; zaps: number };
export const newCarry = (vehicle: VehicleId): Carry => ({ vehicle, stage: 1, hearts: VEHICLES[vehicle].hearts, weapon: 1, engine: 0, shield: 0, zaps: 0 });

export type BreakState = Carry & {
  maxHearts: number; monsters: BMonster[]; shots: BShot[]; items: BItem[]; poofs: Poof[];
  fireCd: number; healIn: number; nextId: number; seed: number;
  /** What happened, for effects and sound only. */
  fx: Fx[];
  /** Countdown to the next 'is it too quiet?' check. */
  keepSec?: number;
};

export const WAKE_M = 45, CHASE_MUL = 1.3, SAFE_START_M = 60;
export const SHOOTER_HP: Record<EnemyKind, number> = { turret: 3, catapult: 4, spinner: 4, sniper: 2, zapper: 3 };
/** Extra hearts over the vehicle's own, and the top gun, engine and shield levels. */
export const ITEM_CAPS = { hearts: 2, weapon: 4, engine: 4, shield: 4 };
export const ENGINE_STEP = 0.1, SHIELD_PER_ITEM = 2, PICKUP_R = 5, DROP_CHANCE = 0.4;
const SHOT_SPEED = 40, SHOT_RANGE_M = 60, MUZZLE_M = 3, SPREAD = 0.14, MONSTER_HIT_R = 3.2, SHOOTER_HIT_R = 3, CLEAR_M = 3;
const FREEZE_MONSTER_SEC = 3, FREEZE_SHOOTER_SEC = 2, POOF_SEC = 0.5;

export const monsterKindsFor = (stage: number): MonsterKind[] =>
  [['slime', 'bat'], ['ghost', 'frog'], ['zombie', 'spider'], ['brute']].slice(0, Math.min(4, stage)).flat() as MonsterKind[];
const monsterCount = (stage: number) => Math.min(40, 10 + 4 * stage);
const shooterCount = (stage: number) => Math.min(24, 5 + 3 * stage);
const itemCount = (stage: number) => 7 + stage;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const ITEMS: ItemKind[] = ['repair', 'blaster', 'engine', 'shield'];

/**
 * A new stage: the start near one side of the map, the flag near the other; monsters, shooters and items spread along
 * the way between (never within SAFE_START_M of the start).
 */
export function startBreakthrough(env: QuestEnv, seed: number, carry: Carry): { state: BreakState; field: EnemyField; start: Vec2; flag: Vec2 } {
  const rng = createRng(seed), g = roadGraph(env.map), s = carry.stage;
  const alongX = env.map.bounds.w >= env.map.bounds.h, ext = alongX ? env.map.bounds.w : env.map.bounds.h, cross = alongX ? env.map.bounds.h : env.map.bounds.w;
  const flip = rng() < 0.5 ? -1 : 1;
  const at = (a: number, c: number) => (alongX ? { x: a, y: c } : { x: c, y: a });
  let start = { ...g.nodes[nearestMainNode(g, at(-0.33 * ext * flip, (rng() - 0.5) * 0.4 * cross))] };
  let flag = { ...g.nodes[nearestMainNode(g, at(0.33 * ext * flip, (rng() - 0.5) * 0.4 * cross))] };
  // The streets cover only part of the map: use the two ends of the network instead.
  if (dist(start, flag) < SPREAD_OF_MAP * ext) {
    const [a, b] = farPair(g);
    [start, flag] = flip > 0 ? [{ ...g.nodes[a] }, { ...g.nodes[b] }] : [{ ...g.nodes[b] }, { ...g.nodes[a] }];
  }
  /** A point along the way, wandering up to `side` metres off the straight line. */
  const along = (r: Rng, side: number) => {
    const t = 0.15 + 0.8 * r(), dx = flag.x - start.x, dy = flag.y - start.y, L = Math.hypot(dx, dy) || 1, off = (r() - 0.5) * 2 * side;
    return { x: start.x + dx * t - (dy / L) * off, y: start.y + dy * t + (dx / L) * off };
  };
  const state: BreakState = {
    ...carry, maxHearts: VEHICLES[carry.vehicle].hearts, monsters: [], shots: [], items: [], poofs: [],
    fireCd: 0, fx: [], healIn: VEHICLES[carry.vehicle].healEverySec, nextId: 1, seed: (seed ^ 0x3c6ef372) >>> 0 || 1,
  };
  const kinds = monsterKindsFor(s);
  for (let tries = 0; state.monsters.length < monsterCount(s) && tries < 400; tries++) {
    const p = { ...g.nodes[nearestMainNode(g, along(rng, 80))] };
    if (dist(p, start) < SAFE_START_M) continue;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    state.monsters.push({ id: state.nextId++, kind, pos: p, hp: MONSTERS[kind].hp, next: -1, awake: false, frozenSec: 0 });
  }
  const field = newField(seed ^ 0x6a09e667, START_GRACE_SEC), sk = kindsForLevel(s + 1);
  for (let tries = 0; field.enemies.length < shooterCount(s) && tries < 400; tries++) {
    const p = roadsideSpot(env.map, rng, along(rng, 40), 0, 120);
    if (!p || dist(p, start) < SAFE_START_M) continue;
    const e = addEnemy(field, sk[field.enemies.length % sk.length], p);
    e.hp = SHOOTER_HP[e.kind];
  }
  for (let i = 0; i < itemCount(s); i++) state.items.push({ id: state.nextId++, kind: ITEMS[Math.floor(rng() * ITEMS.length)], pos: { ...g.nodes[nearestMainNode(g, along(rng, 60))] } });
  return { state, field, start, flag };
}

/** Start and flag closer than this share of the map's longer side are moved to the network's ends. */
const SPREAD_OF_MAP = 0.4;
/** A place needs streets at least this far apart to make a stage. */
export const MIN_STAGE_M = 250;

/** Two nodes of the main street network about as far apart as it gets (two sweeps for the farthest node). */
function farPair(g: RoadGraph): [number, number] {
  const main = mainNetwork(g);
  const farthest = (from: number) => {
    let best = from, bd = -1;
    for (let i = 0; i < g.nodes.length; i++) if (main[i]) { const dd = dist(g.nodes[i], g.nodes[from]); if (dd > bd) { bd = dd; best = i; } }
    return best;
  };
  const a = farthest(Math.max(0, main.indexOf(1))), b = farthest(a);
  return [a, b];
}

/** Whether a map's streets reach far enough for a Breakthrough stage. */
export function stageFits(map: MapData): boolean {
  const g = roadGraph(map);
  if (!g.nodes.length) return false;
  const [a, b] = farPair(g);
  return dist(g.nodes[a], g.nodes[b]) >= MIN_STAGE_M;
}

/** At least this many monsters within KEEP_NEAR_M of you (if the stage has that many left). */
export const MIN_MONSTERS_NEAR = 3;

/** Monsters left far behind are moved to a road ahead of you (asleep, so they wake as you come). */
function keepMonstersNear(b: BreakState, g: RoadGraph, me: Vec2, heading: number, dt: number) {
  b.keepSec = (b.keepSec ?? 0) - dt;
  if (b.keepSec > 0) return;
  b.keepSec = 0.5;
  let missing = Math.min(MIN_MONSTERS_NEAR, b.monsters.length) - b.monsters.filter(m => dist(m.pos, me) <= KEEP_NEAR_M).length;
  if (missing <= 0) return;
  const far = b.monsters.filter(m => dist(m.pos, me) > LEFT_BEHIND_M && !m.hop).sort((x, y) => dist(y.pos, me) - dist(x.pos, me));
  const rng = () => rnd(b);
  for (const m of far) {
    if (missing <= 0) break;
    const p = spotAhead(me, heading, rng, (c, lo, hi) => {
      const a = rng() * Math.PI * 2, r = lo + rng() * (hi - lo);
      return { ...g.nodes[nearestMainNode(g, { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r })] };
    });
    if (!p) break;
    m.pos = p; m.awake = false; m.next = -1; missing -= 1;
  }
}

/** The stage's own random numbers. */
const rnd = (b: BreakState) => { b.seed = (Math.imul(b.seed, 1103515245) + 12345) >>> 0; return b.seed / 2 ** 32; };
const poof = (b: BreakState, pos: Vec2) => b.poofs.push({ pos: { ...pos }, ttl: POOF_SEC });
function maybeDrop(b: BreakState, pos: Vec2) {
  if (rnd(b) < DROP_CHANCE) b.items.push({ id: b.nextId++, kind: ITEMS[Math.floor(rnd(b) * ITEMS.length)], pos: { ...pos } });
}
/** A hit: the shield takes it first, then a heart. `shot`: a road shooter's hit (the field has already said 'hurt'). */
function hurt(b: BreakState, pos: Vec2, shot: boolean) {
  if (b.shield > 0) { b.shield -= 1; pushFx(b.fx, { k: 'block', pos: { ...pos } }); return; }
  b.hearts = Math.max(0, b.hearts - 1);
  if (!shot) pushFx(b.fx, { k: 'hurt', pos: { ...pos } });
}

export type BreakCtx = { pos: Vec2; heading: number; speed: number; fire: boolean; shot: boolean; abilities?: Abilities };

/** A monster takes `n`; at none it pops, counts, and the tougher ones may drop an item. */
function hurtMonster(b: BreakState, m: BMonster, n: number) {
  m.hp -= n; m.awake = true;
  if (m.hp > 0) return;
  b.monsters = b.monsters.filter(x => x !== m); b.zaps += 1; poof(b, m.pos); pushFx(b.fx, { k: 'pop', pos: { ...m.pos } });
  if (MONSTERS[m.kind].tier >= 2) maybeDrop(b, m.pos);
}
/** The same for a road shooter. */
function hurtShooter(b: BreakState, f: EnemyField, e: Enemy, n: number) {
  e.hp = (e.hp ?? 1) - n;
  if (e.hp > 0) { pushFx(b.fx, { k: 'ding', pos: { ...e.pos } }); return; }
  f.enemies = f.enemies.filter(x => x !== e); b.zaps += 1; poof(b, e.pos); maybeDrop(b, e.pos); pushFx(b.fx, { k: 'boom', pos: { ...e.pos } });
}

/** One step of a stage. `ctx.shot`: a road shooter hit you this frame (the field has already applied its invulnerability). */
export function stepBreakthrough(b: BreakState, f: EnemyField, dt: number, env: QuestEnv, ctx: BreakCtx): { dead: boolean } {
  const v = VEHICLES[b.vehicle], g = roadGraph(env.map);
  const solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
  if (ctx.shot) hurt(b, ctx.pos, true);
  // Your vehicle's body: monsters touching any of it hurt, like a shot.
  const body = hullAt(ctx.pos, ctx.heading);
  b.poofs = b.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
  // The ambulance patches itself up.
  if (v.healEverySec > 0) {
    b.healIn -= dt;
    // Up to its starting hearts (repairs picked up beyond that are kept).
    if (b.healIn <= 0) { b.healIn = v.healEverySec; b.hearts = Math.max(b.hearts, Math.min(b.maxHearts, b.hearts + 1)); }
  }
  // Fire.
  b.fireCd = Math.max(0, b.fireCd - dt);
  if (ctx.fire && b.fireCd === 0) {
    const n = SHOTS_AT[b.weapon] ?? 1;
    for (let i = 0; i < n; i++) {
      const a = ctx.heading + (i - (n - 1) / 2) * SPREAD, dir = { x: Math.cos(a), y: Math.sin(a) };
      b.shots.push({ pos: { x: ctx.pos.x + dir.x * MUZZLE_M, y: ctx.pos.y + dir.y * MUZZLE_M }, dir, leftM: SHOT_RANGE_M, power: v.power, big: b.weapon >= 4, flownM: 0 });
    }
    b.fireCd = cooldownFor(b.weapon) * v.fireMul;
    pushFx(b.fx, { k: 'shoot', pos: { x: ctx.pos.x + Math.cos(ctx.heading) * MUZZLE_M, y: ctx.pos.y + Math.sin(ctx.heading) * MUZZLE_M }, dir: ctx.heading });
  }
  // Goo flies in ≤ 1 m steps: it splats on buildings, monsters and shooters.
  b.shots = b.shots.filter(s => {
    let travel = Math.min(SHOT_SPEED * dt, s.leftM);
    s.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st }; s.flownM += st;
      if (s.flownM > CLEAR_M && solid(s.pos)) { pushFx(b.fx, { k: 'splash', pos: { ...s.pos }, dir: Math.atan2(s.dir.y, s.dir.x) }); return false; }
      const m = b.monsters.find(x => !x.hop && dist(x.pos, s.pos) <= MONSTER_HIT_R * MONSTERS[x.kind].size);
      if (m) {
        if (v.freeze) m.frozenSec = FREEZE_MONSTER_SEC;
        hurtMonster(b, m, s.power);
        return false;
      }
      const e = f.enemies.find(x => dist(x.pos, s.pos) <= SHOOTER_HIT_R);
      if (e) {
        if (v.freeze) e.frozenSec = Math.max(e.frozenSec ?? 0, FREEZE_SHOOTER_SEC);
        hurtShooter(b, f, e, s.power);
        return false;
      }
    }
    return s.leftM > 0;
  });
  // A dash runs shooters over; shots Deflect sent back reach theirs.
  const ab = ctx.abilities;
  if (ab && dashing(ab)) for (const e of [...f.enemies]) if (distToHull(e.pos, body) <= DASH_REACH_M && dashTouch(ab, `e${e.id}`)) hurtShooter(b, f, e, ABILITY.dash.damage);
  if (ab) for (const e of stepBounces(ab, f, dt)) if (f.enemies.includes(e)) hurtShooter(b, f, e, ABILITY.deflect.damage);
  // No long quiet stretches: shooters and monsters left far behind come round ahead of you again.
  keepNear(f, env.map, ctx.pos, ctx.heading, dt);
  keepMonstersNear(b, g, ctx.pos, ctx.heading, dt);
  // Monsters wake when you come close, then chase you (bats fly straight); touching one hurts, unless you drive over it.
  for (const m of [...b.monsters]) {
    m.frozenSec = Math.max(0, m.frozenSec - dt);
    m.stunSec = Math.max(0, (m.stunSec ?? 0) - dt);
    const bait = chasesDecoy(ab, m.pos), goal = bait ?? ctx.pos;
    if (!m.awake && (bait || dist(m.pos, ctx.pos) <= WAKE_M)) m.awake = true;
    if (!m.awake) continue;
    const speed = MONSTERS[m.kind].speed * CHASE_MUL * (m.frozenSec > 0 ? 0.5 : 1);
    if (m.stunSec > 0) { /* an EMP has it: it stays where it is */ }
    else if (m.kind === 'bat') {
      const dd = dist(m.pos, goal), st = Math.min(dd, speed * dt);
      if (dd > 1e-9) m.pos = { x: m.pos.x + ((goal.x - m.pos.x) / dd) * st, y: m.pos.y + ((goal.y - m.pos.y) / dd) * st };
    } else stepOnRoads(g, m, goal, speed, dt);
    if (ab?.decoy && monsterTouches(m.pos, MONSTERS[m.kind].size, hullAt(ab.decoy.pos, ab.decoy.heading))) touchDecoy(ab);
    if (!monsterTouches(m.pos, MONSTERS[m.kind].size, body)) continue;
    if (crushes(b.vehicle, MONSTERS[m.kind].tier, ctx.speed)) { b.monsters = b.monsters.filter(x => x !== m); b.zaps += 1; poof(b, m.pos); pushFx(b.fx, { k: 'pop', pos: { ...m.pos } }); continue; }
    if (ab && dashing(ab)) { if (dashTouch(ab, `m${m.id}`)) hurtMonster(b, m, ABILITY.dash.damage); continue; }
    if (ab && deflecting(ab)) { throwBack(m, ctx.pos, p => m.kind !== 'bat' && solid(p)); noteStopped(ab, m.pos); continue; }
    if (f.invulnSec > 0) continue;
    b.monsters = b.monsters.filter(x => x !== m); poof(b, m.pos);
    f.invulnSec = HIT_INVULN_SEC; hurt(b, ctx.pos, false);
  }
  // Items.
  b.items = b.items.filter(it => {
    if (dist(it.pos, ctx.pos) > PICKUP_R) return true;
    if (it.kind === 'repair') b.hearts = Math.min(b.maxHearts + ITEM_CAPS.hearts, b.hearts + 1);
    if (it.kind === 'blaster') b.weapon = Math.min(ITEM_CAPS.weapon, b.weapon + 1);
    if (it.kind === 'engine') b.engine = Math.min(ITEM_CAPS.engine, b.engine + 1);
    if (it.kind === 'shield') b.shield = Math.min(ITEM_CAPS.shield, b.shield + SHIELD_PER_ITEM);
    poof(b, it.pos); pushFx(b.fx, { k: 'pickup', pos: { ...it.pos } });
    return false;
  });
  return { dead: b.hearts <= 0 };
}

/** Driving: the vehicle's speed (plus engine upgrades) and grip. */
export const breakMods = (b: BreakState) => ({ speedMul: VEHICLES[b.vehicle].speed * (1 + ENGINE_STEP * b.engine), grip: VEHICLES[b.vehicle].grip });

/** What you carry out of this stage (afterStage moves you on to the next). */
export const carryOn = (b: BreakState): Carry => ({ vehicle: b.vehicle, stage: b.stage, hearts: b.hearts, weapon: b.weapon, engine: b.engine, shield: b.shield, zaps: b.zaps });
