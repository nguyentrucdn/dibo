import { HULL, hullAt } from './hull';
import { BODY } from './ride';
import { ABILITY, dashReaches, dashTouch, dashing, stepBounces, type Abilities } from './abilities';
import { pushFx, type Fx } from './fx';
import type { MapData, Vec2 } from '../map/types';
import { MONSTERS, SHOTS_AT, cooldownFor } from './battle/battle';
import { HIT_INVULN_SEC, KEEP_NEAR_M, LEFT_BEHIND_M, addEnemy, keepNear, kindsForLevel, newField, roadsideSpot, spotAhead, START_GRACE_SEC, type Enemy, type EnemyField, type EnemyKind } from './enemies';
import { KIND } from './bossKinds';
import { BIG, GIANTS, bodyR, anyAbove, damageTo, highUp, inTheWay, isBig, makeBoss, makeGiant, roverAt, spoils, stageBig, stageNth, takeGift, type Rover } from './bosses';
import { goldenAt } from './looks';
import { shootRocket } from './rockets';
import { roomForMonster } from './monsterTricks';
import { shootMine, takeBlasts } from './minelayer';
import { NEW, roomFor, shieldOf } from './newEnemies';
import { createRng, type Rng } from './rng';
import { flowField, mainNetwork, nearestMainNode, roadGraph, type RoadGraph } from './quests/roadGraph';
import type { MonsterKind, Poof, QuestEnv } from './quests/types';
import { VEHICLES, type VehicleId } from './vehicles';
import { clonks, hurtStreetMonster, monsterAt, stepStreetMonsters, type StreetCtx, type StreetMonster } from './streetMonsters';
import type { Web } from './battle/types';
import { surfaceAt } from '../map/spatial';

/**
 * Breakthrough: get from one side of the city to the flag on the other, through road shooters and monsters. You
 * shoot both; items along the way repair and upgrade your vehicle. Plain data, stepped by `stepBreakthrough`.
 */
export type ItemKind = 'repair' | 'blaster' | 'engine' | 'shield';
export type BItem = { id: number; kind: ItemKind; pos: Vec2 };
export type BMonster = StreetMonster;
export type BShot = { pos: Vec2; dir: Vec2; leftM: number; power: number; big: boolean; flownM: number; /** It has flown over a roof. */ high?: boolean; /** The Hover tank's plasma ball: slow, and it bursts. */ ball?: true };

/** What carries over from one stage to the next. */
export type Carry = { vehicle: VehicleId; stage: number; hearts: number; weapon: number; engine: number; shield: number; zaps: number };
export const newCarry = (vehicle: VehicleId): Carry => ({ vehicle, stage: 1, hearts: VEHICLES[vehicle].hearts, weapon: 1, engine: 0, shield: 0, zaps: 0 });

export type BreakState = Carry & {
  maxHearts: number; monsters: BMonster[]; shots: BShot[]; items: BItem[]; poofs: Poof[];
  fireCd: number; healIn: number; nextId: number; seed: number;
  /** Spiders' webs in flight, and how long one still holds you. */
  webs: Web[]; stuckSec: number; /** In 3D: how many times faster they chase you. */ chase?: number;
  /** Coins for giants and bosses this stage. */
  bonus: number;
  /** An Airship still to come, once you're this near the flag. */
  airship?: { flag: Vec2; atM: number; kind: Rover };
  /** What happened, for effects and sound only. */
  fx: Fx[];
  /** Countdown to the next 'is it too quiet?' check. */
  keepSec?: number;
};

export { WAKE_M, CHASE_MUL } from './streetMonsters';
export const SAFE_START_M = 60;
export const SHOOTER_HP: Record<EnemyKind, number> = { turret: 3, catapult: 4, spinner: 4, sniper: 2, zapper: 3, rammer: NEW.rammer.hp, rocketTruck: NEW.rocketTruck.hp, shieldTower: NEW.shieldTower.hp, helicopter: NEW.helicopter.hp, minelayer: NEW.minelayer.hp, outpost: 60, hq: BIG.hq.hp, fortress: BIG.fortress.hp, airship: BIG.airship.hp, hive: BIG.hq.hp, silo: BIG.hq.hp, carrier: BIG.hq.hp, walker: KIND.walker.hp, mothership: KIND.mothership.hp, driller: KIND.driller.hp, eggSac: 40, siloHatch: 40 };
/** Extra hearts over the vehicle's own, and the top gun, engine and shield levels. */
export const ITEM_CAPS = { hearts: 2, weapon: 4, engine: 4, shield: 4 };
export const ENGINE_STEP = 0.1, SHIELD_PER_ITEM = 2, PICKUP_R = 5, DROP_CHANCE = 0.4;
const SHOT_SPEED = 40, SHOT_RANGE_M = 60, MUZZLE_M = 3, SPREAD = 0.14, CLEAR_M = 3;
const FREEZE_MONSTER_SEC = 3, FREEZE_SHOOTER_SEC = 2, POOF_SEC = 0.5;

export const monsterKindsFor = (stage: number): MonsterKind[] =>
  [['slime', 'bat'], ['ghost', 'frog', 'splitter'], ['zombie', 'spider', 'boomBug'], ['brute', 'beetle', 'mole'], ['witch']].slice(0, Math.min(5, stage)).flat() as MonsterKind[];
/** A stage's machines: the road shooters, then the new ones from their stage on. */
export const stageMachines = (stage: number): EnemyKind[] =>
  [...kindsForLevel(stage + 1), ...([[2, 'rammer'], [3, 'rocketTruck'], [4, 'shieldTower'], [4, 'helicopter'], [5, 'minelayer']] as const).flatMap(([from, k]) => (stage >= from ? [k] : []))];
const monsterCount = (stage: number) => Math.min(40, 10 + 4 * stage);
const shooterCount = (stage: number) => Math.min(24, 5 + 3 * stage);
const itemCount = (stage: number) => 7 + stage;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const ITEMS: ItemKind[] = ['repair', 'blaster', 'engine', 'shield'];

/** A start near one side of the map (or of its middle `mostM`) and a goal near the other, both on the main streets. */
export function endsOfMap(map: MapData, rng: Rng, mostM = Infinity): [Vec2, Vec2] {
  const g = roadGraph(map), alongX = map.bounds.w >= map.bounds.h, { w, h } = map.bounds, ext = Math.min(mostM, alongX ? w : h), cross = Math.min(mostM, alongX ? h : w);
  const flip = rng() < 0.5 ? -1 : 1;
  const at = (a: number, c: number) => (alongX ? { x: a, y: c } : { x: c, y: a });
  const start = { ...g.nodes[nearestMainNode(g, at(-0.33 * ext * flip, (rng() - 0.5) * 0.4 * cross))] };
  const goal = { ...g.nodes[nearestMainNode(g, at(0.33 * ext * flip, (rng() - 0.5) * 0.4 * cross))] };
  if (dist(start, goal) >= SPREAD_OF_MAP * ext) return [start, goal];
  // The streets cover only part of the map: use the two ends of the network instead.
  const [a, b] = farPair(g, mostM / 2);
  return flip > 0 ? [{ ...g.nodes[a] }, { ...g.nodes[b] }] : [{ ...g.nodes[b] }, { ...g.nodes[a] }];
}

/**
 * A new stage: the start near one side of the map, the flag near the other; monsters, shooters and items spread along
 * the way between (never within SAFE_START_M of the start).
 */
export function startBreakthrough(env: QuestEnv, seed: number, carry: Carry): { state: BreakState; field: EnemyField; start: Vec2; flag: Vec2 } {
  const rng = createRng(seed), g = roadGraph(env.map), s = carry.stage;
  const [start, flag] = endsOfMap(env.map, rng);
  /** A point along the way, wandering up to `side` metres off the straight line. */
  const along = (r: Rng, side: number) => {
    const t = 0.15 + 0.8 * r(), dx = flag.x - start.x, dy = flag.y - start.y, L = Math.hypot(dx, dy) || 1, off = (r() - 0.5) * 2 * side;
    return { x: start.x + dx * t - (dy / L) * off, y: start.y + dy * t + (dx / L) * off };
  };
  const state: BreakState = {
    ...carry, maxHearts: VEHICLES[carry.vehicle].hearts, monsters: [], shots: [], items: [], poofs: [], webs: [], stuckSec: 0, bonus: 0,
    fireCd: 0, fx: [], healIn: VEHICLES[carry.vehicle].healEverySec, nextId: 1, seed: (seed ^ 0x3c6ef372) >>> 0 || 1,
  };
  const kinds = monsterKindsFor(s);
  for (let tries = 0; state.monsters.length < monsterCount(s) && tries < 400; tries++) {
    const p = { ...g.nodes[nearestMainNode(g, along(rng, 80))] };
    if (dist(p, start) < SAFE_START_M) continue;
    const first = Math.floor(rng() * kinds.length), kind = kinds.map((_, i) => kinds[(first + i) % kinds.length]).find(k => roomForMonster(state.monsters, k, p))!;
    const id = state.nextId++;
    state.monsters.push({ id, kind, pos: p, hp: MONSTERS[kind].hp, next: -1, awake: false, frozenSec: 0, ...(goldenAt(kind, id, p) ? { golden: true as const } : {}) });
  }
  const field = newField(seed ^ 0x6a09e667, START_GRACE_SEC), sk = stageMachines(s);
  for (let tries = 0; field.enemies.length < shooterCount(s) && tries < 400; tries++) {
    const p = roadsideSpot(env.map, rng, along(rng, 40), 0, 120);
    if (!p || dist(p, start) < SAFE_START_M) continue;
    const turn = field.enemies.length, kind = sk.map((_, i) => sk[(turn + i) % sk.length]).find(k => roomFor(field, k, p))!;
    const e = addEnemy(field, kind, p);
    e.hp = SHOOTER_HP[e.kind];
  }
  for (let i = 0; i < itemCount(s); i++) state.items.push({ id: state.nextId++, kind: ITEMS[Math.floor(rng() * ITEMS.length)], pos: { ...g.nodes[nearestMainNode(g, along(rng, 60))] } });
  // The stage's giant or boss (its own random numbers, so the rest of the stage is laid out as ever).
  const big = stageBig(s), own = createRng(seed ^ 0x1f83d9ab);
  if (big === 'airship') state.airship = { flag, atM: dist(start, flag) / 2, kind: roverAt(stageNth(s) - 1) };
  if (big === 'fortress') makeBoss(addEnemy(field, 'fortress', beforeFlag(g, start, flag)), stageNth(s));
  if (big === 'giant') {
    const mid = { x: (start.x + flag.x) / 2, y: (start.y + flag.y) / 2 }, p = roadsideSpot(env.map, own, mid, 0, 60) ?? roadsideSpot(env.map, own, mid, 0, 200);
    if (p) { const e = addEnemy(field, GIANTS[Math.floor(own() * GIANTS.length)], p); e.hp = SHOOTER_HP[e.kind]; makeGiant(e); }
  }
  return { state, field, start, flag };
}

/** On the street you come by, 30 m or so before the flag. */
const GUARD_M = 30;
function beforeFlag(g: RoadGraph, start: Vec2, flag: Vec2): Vec2 {
  const field = flowField(g, nearestMainNode(g, flag));
  let i = nearestMainNode(g, start), best = i;
  for (let n = 0; n < g.nodes.length && field[i] > GUARD_M; n++) { best = i; const next = g.adj[i].reduce((a, e) => (field[e.to] < field[a] ? e.to : a), i); if (next === i) break; i = next; }
  // Between two corners: just far enough along the last street.
  const a = g.nodes[best], b = g.nodes[i], len = dist(a, b), k = len > 0 ? Math.max(0, Math.min(1, (field[best] - GUARD_M) / len)) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** Start and flag closer than this share of the map's longer side are moved to the network's ends. */
const SPREAD_OF_MAP = 0.4;
/** A place needs streets at least this far apart to make a stage. */
export const MIN_STAGE_M = 250;

/** Two nodes of the main street network about as far apart as it gets (two sweeps for the farthest node). */
function farPair(g: RoadGraph, withinM = Infinity): [number, number] {
  const near = (n: Vec2) => Math.max(Math.abs(n.x), Math.abs(n.y)) <= withinM, main = mainNetwork(g).map((v, i) => (v && near(g.nodes[i]) ? 1 : 0));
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
    if (!roomForMonster(b.monsters, m.kind, p, m)) continue;
    m.pos = p; m.awake = false; m.next = -1; m.dig = undefined; m.brew = undefined; missing -= 1;
  }
}

/** The stage's own random numbers. */
const rnd = (b: BreakState) => { b.seed = (Math.imul(b.seed, 1103515245) + 12345) >>> 0; return b.seed / 2 ** 32; };
const poof = (b: BreakState, pos: Vec2) => b.poofs.push({ pos: { ...pos }, ttl: POOF_SEC });
function maybeDrop(b: BreakState, pos: Vec2, always = false) {
  if (always || rnd(b) < DROP_CHANCE) b.items.push({ id: b.nextId++, kind: ITEMS[Math.floor(rnd(b) * ITEMS.length)], pos: { ...pos } });
}
/** A hit: the shield takes it first, then a heart. `shot`: a road shooter's hit (the field has already said 'hurt'). */
function hurt(b: BreakState, pos: Vec2, shot: boolean) {
  if (b.shield > 0) { b.shield -= 1; pushFx(b.fx, { k: 'block', pos: { ...pos } }); return; }
  b.hearts = Math.max(0, b.hearts - 1);
  if (!shot) pushFx(b.fx, { k: 'hurt', pos: { ...pos } });
}

/** A giant or boss falls: coins, and items on the nearest street. */
function bigFalls(b: BreakState, f: EnemyField, e: Enemy, g: RoadGraph) {
  const { coins, items } = spoils(e), at = g.nodes[nearestMainNode(g, e.pos)];
  f.enemies = f.enemies.filter(x => x !== e); b.zaps += 1; b.bonus += coins;
  pushFx(b.fx, { k: 'bigDown', pos: { ...e.pos }, kind: e.kind, boss: !!e.boss });
  for (let i = 0; i < items; i++) { const a = (i / items) * Math.PI * 2; b.items.push({ id: b.nextId++, kind: ITEMS[Math.floor(rnd(b) * ITEMS.length)], pos: { x: at.x + Math.cos(a) * 3.5, y: at.y + Math.sin(a) * 3.5 } }); }
}

export type BreakCtx = { pos: Vec2; heading: number; speed: number; fire: boolean; shot: boolean; abilities?: Abilities };

/** A road shooter takes `n`; at none it blows up, counts, and may drop an item (unless a Shield tower protects it). */
function hurtShooter(b: BreakState, f: EnemyField, e: Enemy, n: number, g: RoadGraph) {
  if (shieldOf(f, e) || e.locked) { pushFx(b.fx, { k: 'shielded', pos: { ...e.pos } }); return; }
  e.hp = (e.hp ?? 1) - damageTo(e, n);
  if (e.hp > 0) { pushFx(b.fx, { k: 'ding', pos: { ...e.pos } }); return; }
  if (isBig(e)) { bigFalls(b, f, e, g); return; }
  f.enemies = f.enemies.filter(x => x !== e); b.zaps += 1; poof(b, e.pos); maybeDrop(b, e.pos); pushFx(b.fx, { k: 'boom', pos: { ...e.pos } });
}

/** One step of a stage. `ctx.shot`: a road shooter hit you this frame (the field has already applied its invulnerability). */
export function stepBreakthrough(b: BreakState, f: EnemyField, dt: number, env: QuestEnv, ctx: BreakCtx): { dead: boolean } {
  const v = VEHICLES[b.vehicle], g = roadGraph(env.map);
  const solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
  if (ctx.shot) hurt(b, ctx.pos, true);
  // Your vehicle's body: monsters touching any of it hurt, like a shot.
  const size = env.trueSize ? BODY[b.vehicle] : HULL, body = hullAt(ctx.pos, ctx.heading, size);
  b.poofs = b.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
  // The ambulance patches itself up.
  if (v.healEverySec > 0) {
    b.healIn -= dt;
    // Up to its starting hearts (repairs picked up beyond that are kept).
    if (b.healIn <= 0) { b.healIn = v.healEverySec; b.hearts = Math.max(b.hearts, Math.min(b.maxHearts, b.hearts + 1)); }
  }
  const street: StreetCtx = {
    pos: ctx.pos, heading: ctx.heading, speed: ctx.speed, crushTier: v.crushTier, ab: ctx.abilities, body: size, chase: b.chase,
    safe: () => f.invulnSec > 0,
    hurtYou: () => { f.invulnSec = HIT_INVULN_SEC; hurt(b, ctx.pos, false); },
    killed: (m, drops) => { b.zaps += 1; if (m.golden || (drops && MONSTERS[m.kind].tier >= 2)) maybeDrop(b, m.pos, m.golden); },
  };
  // The stage's Airship comes in from ahead once you're half way.
  if (b.airship && dist(ctx.pos, b.airship.flag) <= b.airship.atM) {
    const { kind } = b.airship;
    b.airship = undefined;
    const e = addEnemy(f, kind, { x: ctx.pos.x + Math.cos(ctx.heading) * 90, y: ctx.pos.y + Math.sin(ctx.heading) * 90 });
    makeBoss(e, stageNth(b.stage)); e.boss!.heading = ctx.heading + Math.PI; pushFx(b.fx, { k: 'bigIn', pos: { ...e.pos }, kind });
  }
  if (takeGift(f.enemies)) b.items.push({ id: b.nextId++, kind: 'repair', pos: { ...g.nodes[nearestMainNode(g, ctx.pos)] } });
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
  const overRoofs = anyAbove(f.enemies, ctx.pos);
  b.shots = b.shots.filter(s => {
    let travel = Math.min(SHOT_SPEED * dt, s.leftM);
    s.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st }; s.flownM += st;
      // Goo flies on over a roof while something flies near you, but then it can only hit that.
      if (overRoofs && s.flownM > CLEAR_M && solid(s.pos)) s.high = true;
      else if (s.flownM > CLEAR_M && solid(s.pos)) { pushFx(b.fx, { k: 'splash', pos: { ...s.pos }, dir: Math.atan2(s.dir.y, s.dir.x) }); return false; }
      if (!s.high && (shootRocket(f, s.pos) || shootMine(f, s.pos))) return false;
      const m = s.high ? undefined : monsterAt(b, s.pos);
      if (m) {
        if (clonks(b, m, s.dir)) return false;
        if (v.freeze) m.frozenSec = FREEZE_MONSTER_SEC;
        hurtStreetMonster(b, m, s.power, street);
        return false;
      }
      const e = f.enemies.find(x => (!s.high || highUp(x)) && inTheWay(x) && dist(x.pos, s.pos) <= bodyR(x));
      if (e) {
        if (v.freeze && !isBig(e) && !shieldOf(f, e)) e.frozenSec = Math.max(e.frozenSec ?? 0, FREEZE_SHOOTER_SEC);
        hurtShooter(b, f, e, s.power, g);
        return false;
      }
    }
    return s.leftM > 0;
  });
  takeBlasts(f, () => b.monsters, (m, n) => hurtStreetMonster(b, m, n, street));
  // A dash runs shooters over; shots Deflect sent back reach theirs.
  const ab = ctx.abilities;
  if (ab && dashing(ab)) for (const e of [...f.enemies]) if (dashReaches(e, body) && dashTouch(ab, `e${e.id}`)) hurtShooter(b, f, e, ABILITY.dash.damage, g);
  if (ab) for (const e of stepBounces(ab, f, dt)) if (f.enemies.includes(e)) hurtShooter(b, f, e, ABILITY.deflect.damage, g);
  // No long quiet stretches: shooters and monsters left far behind come round ahead of you again.
  keepNear(f, env.map, ctx.pos, ctx.heading, dt);
  keepMonstersNear(b, g, ctx.pos, ctx.heading, dt);
  stepStreetMonsters(b, dt, env, street);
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
