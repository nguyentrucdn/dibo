import { insideWorld, roadAt, surfaceAt } from '../../map/spatial';
import type { Vec2 } from '../../map/types';
import {
  BANNER_SEC, SKILL_EVERY_SEC, STREET_ITEM_SEC, arsRnd, crushTier, damageShooter, hasScifi, hurtArsenal, isGunship, killShooter, pickUp, rollItem, spent, stepCombat, streetCtx, tickBoosts, tierDef, topTier,
  type Arsenal, type ArsItemKind,
} from '../arsenal';
import { ABILITY, SKILL_IDS, USES_PER_PICKUP, collectSkill, dashReaches, dashTouch, dashing, isSkill, stepBounces } from '../abilities';
import { AIRSHIP_AFTER_SEC, GIANT_AFTER_SEC, flies, isBig, isBuilding, takeGift } from '../bosses';
import { PICKUP_R } from '../breakthrough';
import { roadsideSpot, type EnemyField } from '../enemies';
import { FLIGHT, FLY_KINDS, UFO_ODDS, stepFlight, type FlyKind } from '../flight';
import { stepCraft } from '../ufo';
import { pushFx } from '../fx';
import { distToHull, hullAt } from '../hull';
import { bodyOf } from '../ride';
import { shieldOf } from '../newEnemies';
import { createRng } from '../rng';
import { stepStreetMonsters } from '../streetMonsters';
import { CRUSH_SPEED } from '../vehicles';
import { STRINGS } from '../../strings';
import { dist } from './common';
import { CHASE_REACH_M, flowFieldTo, nearestNode, roadGraph, type RoadGraph } from './roadGraph';
import type { QuestEnv, QuestState, TickCtx } from './types';
import { WEAPON, WEAPON_KINDS, type WeaponKind } from '../weaponData';
import { stepWeapons } from '../weapons';

/** What Survival and Destroy the HQ share: you, your ride and gun, what you pick up, and what lands on the streets. */

/** Street items land this far from you. Crushing: how close a shooter is to the hull. */
const ITEM_MIN_M = 80, ITEM_MAX_M = 200, CRUSH_REACH_M = 1.6;
const SKILL_MIN_M = 40, SKILL_MAX_M = 110;

export const pick = <T>(xs: readonly T[], r: number) => xs[Math.floor(r * xs.length) % xs.length];

/** A street `minM`–`maxM` from `at` with a way to you, if there is one. */
export function streetSpot(g: RoadGraph, rng: () => number, you: Vec2, at: Vec2, minM: number, maxM: number): Vec2 | null {
  const way = flowFieldTo(g, [nearestNode(g, you)], CHASE_REACH_M);
  const near = g.nodes.filter((n, i) => { const m = dist(n, at); return m >= minM && m <= maxM && way[i] <= CHASE_REACH_M; });
  return near.length ? { ...pick(near, rng()) } : null;
}

/** The monsters' own random numbers, so the machines come just as they did without them. */
export const monsterRng = (a: Arsenal) => () => { a.monsterSeed = (Math.imul(a.monsterSeed, 1103515245) + 12345) >>> 0; return a.monsterSeed / 2 ** 32; };

/** The weapon discs' own random numbers, so everything else comes as it did without them. */
const weaponRng = (a: Arsenal) => () => { a.weaponSeed = (Math.imul(a.weaponSeed, 1103515245) + 12345) >>> 0; return a.weaponSeed / 2 ** 32; };
const isWeapon = (k: ArsItemKind) => (WEAPON_KINDS as string[]).includes(k);
const anyWeapon = (a: Arsenal): WeaponKind => pick(WEAPON_KINDS, weaponRng(a)());

/** An item on a street `minM`–`maxM` from you (none if no street is in reach). */
export function placeItem(a: Arsenal, map: Parameters<typeof roadsideSpot>[0], at: Vec2, kind: ArsItemKind, minM: number, maxM: number, rnd = () => arsRnd(a)) {
  const spot = roadsideSpot(map, createRng(rnd() * 2 ** 31), at, minM, maxM);
  if (spot) a.items.push({ id: a.nextId++, kind, pos: spot });
}

const youIn = (q: QuestState, ctx: TickCtx) => ({ pos: ctx.pos, heading: ctx.heading, speed: ctx.speed, abilities: q.abilities, fire: ctx.fire, special: !!ctx.special, swap: !!ctx.swap });

/** One step of your side of a fight: hits, shooting, monsters, dashing, picking things up, flying. False: you're out. */
export const fightOn = (q: QuestState, dt: number, env: QuestEnv, ctx: TickCtx): boolean =>
  shootOn(q, dt, env, ctx) && monstersOn(q, dt, env, ctx) && driveOn(q, dt, env, ctx);

/** A shooter's hit on you, then your gun, missiles and bombs. */
export function shootOn(q: QuestState, dt: number, env: QuestEnv, ctx: TickCtx): boolean {
  const c = q.counters, a = q.arsenal!;
  if (ctx.shot) {
    const hit = hurtArsenal(a, ctx.pos);
    c.hearts = a.hearts;
    if (hit === 'dead') { q.over = 'defeated'; return false; }
  }
  stepCombat(a, q.enemies!, dt, env, youIn(q, ctx));
  stepWeapons(a, q.enemies!, dt, env, youIn(q, ctx));
  stepCraft(a, q.enemies!, dt, env, youIn(q, ctx));
  return true;
}

/** The monsters after you. */
export function monstersOn(q: QuestState, dt: number, env: QuestEnv, ctx: TickCtx): boolean {
  const c = q.counters, a = q.arsenal!;
  stepStreetMonsters(a, dt, env, { ...streetCtx(a, q.enemies!, youIn(q, ctx)), body: bodyOf(q, env), chase: a.chase });
  c.hearts = a.hearts;
  if (a.hearts <= 0) { q.over = 'defeated'; return false; }
  return true;
}

/** The two discs of an upgrade lie this far apart. */
const APART_M = 14, SKY_APART_M = 22;
/** Beside an upgrade, the sci-fi ride you could have instead. */
function offerScifi(a: Arsenal, env: QuestEnv): void {
  if (!hasScifi(a.tier + 1, a.sky)) return;
  const apart = a.sky ? SKY_APART_M : APART_M;
  for (const it of a.items.filter(x => x.kind === 'upgrade' && x.pair === undefined)) {
    const dir = roadAt(env.index, it.pos)?.dir ?? { x: 1, y: 0 }, solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
    const spot = [apart, -apart].flatMap(m => [{ x: it.pos.x + dir.x * m, y: it.pos.y + dir.y * m }, { x: it.pos.x - dir.y * m, y: it.pos.y + dir.x * m }]).find(p => (a.sky || !solid(p)) && insideWorld(env.index, p));
    it.pair = it.id;
    if (spot) a.items.push({ id: a.nextId++, kind: 'scifi', pos: spot, pair: it.id });
  }
}

/** What you run into (dashing, crushing, picking up), your boosts and your flight. */
export function driveOn(q: QuestState, dt: number, env: QuestEnv, ctx: TickCtx): boolean {
  const c = q.counters, f = q.enemies!, a = q.arsenal!;
  // A dash hurts the shooters it runs into; shots Deflect sent back reach theirs.
  const ab = q.abilities;
  if (ab && dashing(ab)) {
    const hull = hullAt(ctx.pos, ctx.heading, bodyOf(q, env));
    for (const e of [...f.enemies]) if (dashReaches(e, hull) && dashTouch(ab, `e${e.id}`)) damageShooter(a, f, e, ABILITY.dash.damage);
  }
  if (ab) for (const e of stepBounces(ab, f, dt)) if (f.enemies.includes(e)) damageShooter(a, f, e, ABILITY.deflect.damage);
  // The MBT drives over shooters it touches at speed.
  if (crushTier(a) >= 1 && Math.abs(ctx.speed) > CRUSH_SPEED) {
    const hull = hullAt(ctx.pos, ctx.heading, bodyOf(q, env));
    for (const e of f.enemies.filter(x => distToHull(x.pos, hull) <= CRUSH_REACH_M && !isBig(x) && !isBuilding(x) && !flies(x) && !shieldOf(f, x))) killShooter(a, f, e);
  }
  offerScifi(a, env);
  const gone = new Set<number>();
  a.items = a.items.filter(it => {
    if (it.pair !== undefined && gone.has(it.pair)) return false;
    if (dist(it.pos, ctx.pos) > PICKUP_R || spent(a, it)) return true;
    if (it.pair !== undefined) gone.add(it.pair);
    if (isSkill(it.kind)) {
      if (q.abilities) collectSkill(q.abilities, it.kind);
      a.skillIn = SKILL_EVERY_SEC;
      a.banner = { text: STRINGS.skillGot(it.kind, USES_PER_PICKUP), sec: BANNER_SEC };
    } else pickUp(a, it.kind);
    a.poofs.push({ pos: { ...it.pos }, ttl: 0.5 });
    pushFx(a.fx, { k: 'pickup', pos: { ...it.pos } });
    // A swap disc stays for the others.
    if (it.kind === 'swap') { a.swapped = it.id; it.left = (it.left ?? 1) - 1; return it.left > 0; }
    return false;
  });
  if (gone.size) a.items = a.items.filter(it => it.pair === undefined || !gone.has(it.pair));
  tickBoosts(a, dt);
  c.hearts = a.hearts;
  // Out over water: fine on a ride that hovers; if you've just lost it, you're carried to the nearest street.
  const over = !a.air.up && surfaceAt(env.index, ctx.pos) === 'water';
  a.wet = over && !!tierDef(a).hovers;
  f.overMines = !a.air.up && !!tierDef(a).skims;
  if (over && !a.wet) { a.air.up = a.air.hop = true; a.air.sec = 0; }
  stepFlight(a.air, dt, isGunship(a), env.index, ctx.pos, a.fx);
  // Gliding down, nothing can hurt or hold you.
  if (a.air.glide) { f.invulnSec = Math.max(f.invulnSec, FLIGHT.safeSec); a.stuckSec = 0; }
  return true;
}

/** The swap disc lies this far from an outpost's other things (m). */
const SWAP_M = 20;
/** What big ones left goes on the nearest street, and a fallen Airship starts the clock for the next ones. */
export function placeFallen(a: Arsenal, g: RoadGraph, sec: number) {
  for (const x of a.fallen.splice(0)) {
    const at = g.nodes[nearestNode(g, x.pos)];
    const n = x.items + (x.arms ?? 0);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, best: ArsItemKind = a.tier < topTier(a) ? 'upgrade' : 'repair';
      a.items.push({ id: a.nextId++, kind: i >= x.items ? anyWeapon(a) : x.boss && i === 0 ? best : rollItem(arsRnd(a)), pos: { x: at.x + Math.cos(t) * 3.5, y: at.y + Math.sin(t) * 3.5 } });
    }
    if (x.swaps) {
      // Down the street from the rest, so that you choose to take it.
      const way = [...g.adj[nearestNode(g, x.pos)]].sort((p, q) => q.len - p.len)[0], to = way ? g.nodes[way.to] : at, k = way ? Math.min(1, SWAP_M / way.len) : 0;
      a.items.push({ id: a.nextId++, kind: 'swap', pos: { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k }, left: x.swaps });
    }
    if (x.boss) { a.giantAt = sec + GIANT_AFTER_SEC; a.airshipAt = sec + AIRSHIP_AFTER_SEC; }
  }
}

/** What giants and bosses leave: their items, and a boss's repair on the street by you. */
export function leavings(a: Arsenal, f: EnemyField, map: Parameters<typeof roadsideSpot>[0], pos: Vec2, sec: number): void {
  const g = roadGraph(map);
  placeFallen(a, g, sec);
  if (takeGift(f.enemies)) a.items.push({ id: a.nextId++, kind: 'repair', pos: { ...g.nodes[nearestNode(g, pos)] } });
}

/** The next flight (🚁, ✈️ or 🛸), when it's due. */
export function flightDisc(a: Arsenal, map: Parameters<typeof roadsideSpot>[0], pos: Vec2): void {
  const isFly = (k: ArsItemKind) => (FLY_KINDS as string[]).includes(k), luck = weaponRng(a);
  if (isGunship(a)) a.items = a.items.filter(it => !isFly(it.kind));
  else if (!a.air.up && a.air.nextIn === 0 && !a.items.some(it => isFly(it.kind))) placeItem(a, map, pos, luck() < UFO_ODDS ? 'ufo' : pick<FlyKind>(['fly', 'jet'], luck()), FLIGHT.discMinM, FLIGHT.discMaxM);
}

/** Every so often an item on a street near you, a skill disc and a weapon disc, one of each at a time. */
export function streetSupplies(a: Arsenal, dt: number, map: Parameters<typeof roadsideSpot>[0], pos: Vec2): void {
  a.streetIn -= dt;
  if (a.streetIn <= 0) { a.streetIn = STREET_ITEM_SEC; placeItem(a, map, pos, rollItem(arsRnd(a)), ITEM_MIN_M, ITEM_MAX_M); }
  // A skill disc near you, one at a time.
  a.skillIn -= dt;
  if (a.skillIn <= 0 && !a.items.some(it => isSkill(it.kind))) placeItem(a, map, pos, SKILL_IDS[Math.floor(arsRnd(a) * SKILL_IDS.length)], SKILL_MIN_M, SKILL_MAX_M);
  a.weaponIn -= dt;
  if (a.weaponIn <= 0 && !a.items.some(it => isWeapon(it.kind) && dist(it.pos, pos) <= WEAPON.maxM + 40)) placeItem(a, map, pos, anyWeapon(a), WEAPON.minM, WEAPON.maxM, weaponRng(a));
}
