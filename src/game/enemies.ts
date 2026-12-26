import { mapCache } from '../map/mapCaches';
import { distToHull, hullAt, type Hull } from './hull';
import { pushFx, type Fx } from './fx';
import { bounceBack, dashing, deflecting, hitDecoy, noteStopped, type Abilities } from './abilities';
import { pointInRing } from '../map/spatial';
import type { MapData, Vec2 } from '../map/types';
import type { QuestKind } from './quests/types';
import { NEW, roomFor } from './newEnemies';
import type { RoadGraph } from './quests/roadGraph';
import { stepRockets, type Rocket } from './rockets';
import { calmHeli, stepHelicopter, type Heli } from './helicopter';
import { stepMinelayer, stepMines, type Lay, type Mine } from './minelayer';
import { stallRammer, stepRammer } from './rammer';
import { isShut, stepHatch } from './bossKinds';
import { BIG, softenBig, stepBoss, type Body, type Boss, type BossKind } from './bosses';
import { createRng, type Rng } from './rng';

/**
 * Road shooters: cartoon enemies beside the streets that fire at you while you're in range. Plain data, stepped by
 * `stepEnemies`; every random number comes from the field's own seed, so a run plays the same way for the same seed.
 */
export type EnemyKind = 'turret' | 'catapult' | 'spinner' | 'sniper' | 'zapper' | 'rammer' | 'rocketTruck' | 'shieldTower' | 'helicopter' | 'minelayer' | 'outpost' | 'eggSac' | 'siloHatch' | BossKind;
export const ENEMY: Record<EnemyKind, { rangeM: number; everySec: number }> = {
  turret: { rangeM: 60, everySec: 1.6 },
  catapult: { rangeM: 60, everySec: 3 },
  spinner: { rangeM: 45, everySec: 4 },
  sniper: { rangeM: 60, everySec: 4 },
  zapper: { rangeM: 45, everySec: 5 },
  // The solo fights only (newEnemies.ts).
  rammer: { rangeM: NEW.rammer.revAtM, everySec: 0 },
  rocketTruck: { rangeM: NEW.rocketTruck.rangeM, everySec: NEW.rocketTruck.everySec },
  shieldTower: { rangeM: NEW.shieldTower.rangeM, everySec: 0 },
  helicopter: { rangeM: NEW.helicopter.rangeM, everySec: NEW.helicopter.everySec },
  minelayer: { rangeM: NEW.nearM, everySec: 0 },
  // Destroy the HQ's radar bunker has a mortar of its own.
  outpost: { rangeM: 60, everySec: 4 },
  // The bosses (bosses.ts) keep their own time.
  hq: { rangeM: 90, everySec: 0 },
  hive: { rangeM: 90, everySec: 0 },
  silo: { rangeM: 90, everySec: 0 },
  carrier: { rangeM: 90, everySec: 0 },
  walker: { rangeM: 90, everySec: 0 },
  mothership: { rangeM: 120, everySec: 0 },
  driller: { rangeM: 120, everySec: 0 },
  // Round a Monster hive (raid.ts hatches them) and a Missile silo (bossKinds.ts).
  eggSac: { rangeM: 0, everySec: 9 },
  siloHatch: { rangeM: 90, everySec: 4 },
  fortress: { rangeM: 90, everySec: 0 },
  airship: { rangeM: 120, everySec: 0 },
};
export const HIT_INVULN_SEC = 1.5;
export const BOLT = { speed: 34, r: 2.2 }, PELLET = { speed: 18, r: 1.3 }, SNIPE = { speed: 60, r: 1.2 };
/** How big each shot looks (metres): against a vehicle's body, a shot hits when it touches it. */
export const SHOT_SIZE: Record<BulletKind, number> = { bolt: 0.6, pellet: 0.3, snipe: 0.3 };
export const MELON_SEC = 1.5, MELON_R = 4, MELON_LEAD_SEC = 1.2;
export const SPIRAL_WAVES = 3, SPIRAL_PELLETS = 8, SPIRAL_GAP_SEC = 0.25, SPIRAL_TURN = 0.25;
export const AIM_SEC = 1, AIM_LOCK_SEC = 0.25;
export const ZAP_WARN_SEC = 1.2, ZAP_BEAM_SEC = 0.8, ZAP_LEN_M = 30, ZAP_HALF_W = 1.8;

export type Enemy = {
  id: number; kind: EnemyKind; pos: Vec2; cd: number;
  /** Spinner: waves left in this burst, time to the next one, and the spiral's turn. */
  burst: number; waveCd: number; phase: number;
  /** Sniper: the aiming line's direction (radians) and time to the shot. */
  aim?: { dir: number; leftSec: number };
  /** Zapper: the stripe, its warning time left, then the beam's. */
  zap?: { a: Vec2; b: Vec2; warnSec: number; beamSec: number; /** This beam has already counted against the decoy. */ decoyHit?: boolean; /** Deflect has already flashed for this beam. */ blocked?: boolean };
  /** Breakthrough: shooters can be destroyed (hit points) and frozen (no firing while it lasts). */
  hp?: number; frozenSec?: number;
  /** A giant, its wind-up before it fires (`dir`: where it will), and the Railgun's second shot. */
  giant?: true; maxHp?: number; /** Damage a giant or boss will still take in full just now. */ soft?: number; wind?: { leftSec: number; dir: number }; again?: boolean;
  boss?: Boss;
  /** Destroy the HQ: asleep (it does nothing), can't be hurt just now, the outpost this is, one of the headquarters' gun
   *  towers, the outpost it guards and its place there, on patrol. */
  idle?: true; locked?: true; site?: number; tower?: true; post?: number; home?: Vec2; patrol?: true;
  /** Rammer: what it's doing, for how long, and the way its charge goes (`next`: the street corner it's driving to). */
  ram?: { state: 'drive' | 'rev' | 'charge' | 'stall'; leftSec: number; dir: number; leftM: number; next: number; /** It has flown after you, so it may be over a house. */ flew?: boolean };
  heli?: Heli;
  lay?: Lay;
  /** A silo hatch: open for this much longer. An egg sac: about to hatch. */
  open?: number;
};
export type BulletKind = 'bolt' | 'pellet' | 'snipe';
export type Bullet = { kind: BulletKind; pos: Vec2; vel: Vec2; r: number; leftM: number; flownM: number; /** A sky monster's: what it looks like. */ look?: 'fire' | 'spark' | 'ray' | 'slime' };
/** A catapult melon in the air: it lands on `to` when `leftSec` runs out. */
export type Melon = { from: Vec2; to: Vec2; leftSec: number };
/** `graceSec`: nobody fires until it runs out (a run's first seconds, so you can get going). */
/** `fx`: what happened, for effects and sound only. */
export type EnemyField = { /** Survival, as it goes on: how many times faster shots fly and machines fire. */ heat?: { fast: number; rate: number }; enemies: Enemy[]; bullets: Bullet[]; melons: Melon[]; /** Rockets in flight (solo fights only). */ rockets: Rocket[]; /** Mines on the streets, and where some have just gone off (solo fights only). */ mines: Mine[]; mineBlasts: Vec2[]; invulnSec: number; hits: number; nextId: number; seed: number; graceSec: number; fx: Fx[]; keepSec?: number; /** You glide over mines without setting them off. */ overMines?: boolean; /** Turrets aim at where you will be, not where you are (Flight Survival: a plane outruns the rest). */ leads?: boolean };
export const START_GRACE_SEC = 3;

export const newField = (seed: number, graceSec = 0): EnemyField => ({ enemies: [], bullets: [], melons: [], rockets: [], mines: [], mineBlasts: [], invulnSec: 0, hits: 0, nextId: 1, seed: seed >>> 0 || 1, graceSec, fx: [] });
/** The field's own random numbers. */
const rnd = (f: EnemyField) => { f.seed = (Math.imul(f.seed, 1103515245) + 12345) >>> 0; return f.seed / 2 ** 32; };

export function addEnemy(f: EnemyField, kind: EnemyKind, pos: Vec2): Enemy {
  const e: Enemy = { id: f.nextId++, kind, pos: { ...pos }, cd: ENEMY[kind].everySec * (0.3 + 0.7 * rnd(f)), burst: 0, waveCd: 0, phase: 0 };
  f.enemies.push(e);
  return e;
}

/** Deliveries' kinds (Breakthrough and Survival add the new machines to these). */
export const kindsForLevel = (level: number): EnemyKind[] =>
  (['turret', 'catapult', 'spinner', 'sniper', 'zapper'] as const).filter((_, i) => i < 2 || level >= i + 1);
export const countForLevel = (level: number) => Math.min(12, 3 + Math.floor((Math.max(1, level) - 1) / 2));

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x);
function distToSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
const shoot = (f: EnemyField, kind: BulletKind, from: Vec2, dir: number, spec: { speed: number; r: number }, leftM: number) =>
  f.bullets.push({ kind, pos: { ...from }, vel: { x: Math.cos(dir) * spec.speed * (f.heat?.fast ?? 1), y: Math.sin(dir) * spec.speed * (f.heat?.fast ?? 1) }, r: spec.r, leftM, flownM: 0 });

/** Where a shot at `speed` from `a` meets someone at `p` going at `vel` (worked out in a few rounds; at most 2 s ahead). */
function ahead(a: Vec2, p: Vec2, vel: Vec2, speed: number): Vec2 {
  let q = p;
  for (let i = 0; i < 5; i++) { const t = Math.min(2, dist(a, q) / speed); q = { x: p.x + vel.x * t, y: p.y + vel.y * t }; }
  return q;
}

/** The one Helicopter (or Minelayer) that comes at you: the nearest, once it's near enough. */
function nearestOf(f: EnemyField, kind: EnemyKind, you: Vec2): Enemy | undefined {
  let best: Enemy | undefined, bd = NEW.nearM;
  for (const e of f.enemies) if (e.kind === kind && !e.idle) { const m = dist(e.pos, you); if (m <= bd) { bd = m; best = e; } }
  return best;
}

/**
 * One step: shooters in range fire (each its own way), shots fly (straight through buildings: no hiding behind them),
 * melons land, beams burn. `solid` (where buildings and water are) only stops Rammers, which drive on `roads` (or fly over everything, while you're in the `air`). Returns `hit` once per hit;
 * after a hit you can't be hit again for HIT_INVULN_SEC. `ab`: a dash lets everything through you, Deflect stops it,
 * and shooters with the decoy in range go for that instead of you. `others`: teammates a boss's attacks can reach too.
 */
export function stepEnemies(f: EnemyField, dt: number, player: Vec2, vel: Vec2, solid: (p: Vec2) => boolean, hull?: Hull, ab?: Abilities, roads?: RoadGraph, air = false, others?: readonly Body[]): { hit: boolean } {
  let hit = false;
  /** Something reached you: true if it's spent (it hurt you, or Deflect took it; `shot`: that sends it back). */
  const reach = (shot: Vec2 | null): boolean => {
    if (dashing(ab)) return false;
    if (deflecting(ab)) { noteStopped(ab!, player); if (shot) bounceBack(ab!, f, shot); } else hit = true;
    return true;
  };
  f.invulnSec = Math.max(0, f.invulnSec - dt);
  if (f.graceSec > 0) { f.graceSec = Math.max(0, f.graceSec - dt); return { hit: false }; }
  // Only the two nearest Rammers come at you; the rest wait their turn.
  const rammers = f.enemies.filter(e => e.kind === 'rammer' && !e.idle);
  const awake = rammers.length <= 2 ? rammers : rammers.map(e => ({ e, d: dist(e.pos, player) })).sort((a, b) => a.d - b.d).slice(0, 2).map(x => x.e);
  const heli = nearestOf(f, 'helicopter', player), layer = nearestOf(f, 'minelayer', player);
  const hot = f.heat?.fast ?? 1, rate = f.heat?.rate ?? 1;
  for (const e of [...f.enemies]) {
    softenBig(e, dt);
    if (e.idle) continue;
    if (e.frozenSec && e.frozenSec > 0) { e.frozenSec = Math.max(0, e.frozenSec - dt); e.ram = undefined; e.wind = undefined; calmHeli(e); continue; }
    if (e.boss) {
      const parts = hull ?? { a: player, b: player, r: 1 };
      stepBoss(e, dt, ENEMY[e.kind].rangeM, {
        others, me: player, vel, hull: parts, ab, fx: f.fx, solid, // It can lean on you for many frames: one flash is enough.
        touch: () => { if (!deflecting(ab) || !ab!.stopped) reach(null); },
        count: kind => f.enemies.filter(x => x.kind === kind && !x.giant && dist(x.pos, player) <= NEW.nearM).length,
        send: (kind, at, hp) => { const x = addEnemy(f, kind, at); x.hp = hp; x.cd = Math.max(x.cd, 1.5); },
        spit: (from, dir, speed, leftM, look) => { shoot(f, 'pellet', from, dir, { speed, r: PELLET.r }, leftM); f.bullets[f.bullets.length - 1].look = look; },
      });
      continue;
    }
    const spec = ENEMY[e.kind], decoy = ab?.decoy;
    const fooled = !!decoy && dist(e.pos, decoy.pos) <= spec.rangeM, target = fooled ? decoy.pos : player, lead = fooled ? 0 : MELON_LEAD_SEC;
    const inRange = dist(e.pos, target) <= spec.rangeM;
    if (e.kind === 'eggSac') continue;
    if (e.kind === 'siloHatch') {
      if (inRange || !isShut(e)) stepHatch(e, dt, target, () => { f.melons.push({ from: { ...e.pos }, to: { x: target.x + vel.x * lead, y: target.y + vel.y * lead }, leftSec: MELON_SEC }); pushFx(f.fx, { k: 'fire', kind: e.kind, pos: { ...e.pos }, dir: toward(e.pos, target) }); });
      continue;
    }
    e.cd = Math.max(0, e.cd - (e.tower ? dt * BIG.hq.towerPace : e.kind === 'rocketTruck' ? dt : dt * rate));
    // Its last moments before firing are the warning, so they only run while you're in range.
    if (e.kind === 'rocketTruck' && !inRange) e.cd = Math.max(e.cd, NEW.rocketTruck.windSec);
    const ready = e.cd === 0 && inRange;
    const fired = (dir: number) => pushFx(f.fx, { k: 'fire', kind: e.kind, pos: { ...e.pos }, dir });
    if (e.giant && (e.kind === 'turret' || e.kind === 'spinner')) {
      // A giant shows what's coming first.
      if (!e.wind) { if (ready && e.burst === 0) e.wind = { leftSec: BIG.giant.windSec, dir: toward(e.pos, target) }; }
      else if ((e.wind.leftSec -= dt) <= 0) {
        if (e.kind === 'spinner') { e.burst = SPIRAL_WAVES; e.waveCd = 0; }
        else { for (let k = 0; k < BIG.giant.fan; k++) shoot(f, 'bolt', e.pos, e.wind.dir + (k - (BIG.giant.fan - 1) / 2) * BIG.giant.fanStep, BOLT, spec.rangeM + 15); fired(e.wind.dir); }
        e.wind = undefined; e.cd = spec.everySec;
      }
    } else if (e.kind === 'turret' && ready) { const d = toward(e.pos, f.leads && !fooled ? ahead(e.pos, target, vel, BOLT.speed * hot) : target); shoot(f, 'bolt', e.pos, d, BOLT, spec.rangeM + 15); fired(d); e.cd = spec.everySec; }
    if ((e.kind === 'catapult' || e.kind === 'outpost') && ready) {
      const to = { x: target.x + vel.x * lead, y: target.y + vel.y * lead }, a = toward(e.pos, to) + Math.PI / 2;
      f.melons.push({ from: { ...e.pos }, to, leftSec: MELON_SEC });
      if (e.giant) for (const m of [-BIG.giant.sideM, BIG.giant.sideM]) f.melons.push({ from: { ...e.pos }, to: { x: to.x + Math.cos(a) * m, y: to.y + Math.sin(a) * m }, leftSec: MELON_SEC });
      fired(toward(e.pos, target));
      e.cd = spec.everySec;
    }
    if (e.kind === 'spinner') {
      if (ready && e.burst === 0 && !e.giant) { e.burst = SPIRAL_WAVES; e.waveCd = 0; e.cd = spec.everySec; }
      if (e.burst > 0) {
        e.waveCd -= dt;
        if (e.waveCd <= 0) {
          for (let k = 0; k < SPIRAL_PELLETS; k++) shoot(f, 'pellet', e.pos, e.phase + (k * Math.PI * 2) / SPIRAL_PELLETS, PELLET, spec.rangeM + 10);
          // A giant's second spiral turns the other way.
          if (e.giant) for (let k = 0; k < SPIRAL_PELLETS; k++) shoot(f, 'pellet', e.pos, Math.PI / SPIRAL_PELLETS - e.phase + (k * Math.PI * 2) / SPIRAL_PELLETS, PELLET, spec.rangeM + 10);
          fired(e.phase);
          e.phase += SPIRAL_TURN; e.burst -= 1; e.waveCd = SPIRAL_GAP_SEC;
        }
      }
    }
    if (e.kind === 'sniper') {
      const sight = () => toward(e.pos, f.leads && !fooled ? ahead(e.pos, target, vel, SNIPE.speed * hot) : target);
      if (e.aim) {
        e.aim.leftSec -= dt;
        if (e.aim.leftSec > AIM_LOCK_SEC) e.aim.dir = sight();
        if (e.aim.leftSec <= 0) { shoot(f, 'snipe', e.pos, e.aim.dir, SNIPE, spec.rangeM + 20); fired(e.aim.dir); e.aim = undefined; e.cd = spec.everySec;
          // A giant shoots twice.
          e.again = !!e.giant && !e.again;
          if (e.again) e.aim = { dir: sight(), leftSec: BIG.giant.windSec };
        }
      } else if (ready) e.aim = { dir: sight(), leftSec: AIM_SEC };
    }
    if (e.kind === 'rocketTruck' && ready) {
      const d = toward(e.pos, target);
      f.rockets.push({ id: f.nextId++, pos: { ...e.pos }, dir: d, leftSec: NEW.rocketTruck.flySec }); e.cd = spec.everySec;
      pushFx(f.fx, { k: 'rocket', pos: { ...e.pos }, dir: d });
    }
    if (e.kind === 'helicopter' && (e === heli || (e.heli && e.heli.state !== 'fly'))) {
      stepHelicopter(e, dt, { me: player, hull: hull ?? { a: player, b: player, r: 1 }, lure: fooled ? decoy : null, ab, fx: f.fx, touch: () => { reach(null); } });
    }
    if (e === layer && roads) stepMinelayer(e, f, dt, { me: player, facing: hull ? Math.atan2(hull.b.y - hull.a.y, hull.b.x - hull.a.x) : Math.atan2(vel.y, vel.x), roads, solid });
    if (e.kind === 'rammer' && roads) {
      const busy = !!e.ram && e.ram.state !== 'drive';
      // (One your flight left over a house comes down to a street first.)
      if (!busy && (!awake.includes(e) || dist(e.pos, player) > NEW.nearM) && (air || !e.ram?.flew || !solid(e.pos))) continue;
      const was = e.ram?.state, bait = ab?.decoy && dist(e.pos, ab.decoy.pos) <= NEW.nearM ? ab.decoy : null;
      if (stepRammer(e, dt, { target: bait?.pos ?? player, roads, solid: air ? () => false : solid, air })) pushFx(f.fx, { k: 'crunch', pos: { ...e.pos } });
      if (e.ram!.state === 'rev' && was !== 'rev') pushFx(f.fx, { k: 'rev', pos: { ...e.pos } });
      if (e.ram!.state === 'charge') {
        const touches = (h: Hull) => distToHull(e.pos, h) <= NEW.rammer.touchM;
        if (bait && touches(hullAt(bait.pos, bait.heading))) { hitDecoy(ab!); stallRammer(e); pushFx(f.fx, { k: 'crunch', pos: { ...e.pos } }); }
        else if (touches(hull ?? { a: player, b: player, r: 1 }) && reach(null)) { stallRammer(e, deflecting(ab) ? player : undefined); pushFx(f.fx, { k: 'crunch', pos: { ...e.pos } }); }
      }
    }
    if (e.kind === 'zapper') {
      if (e.zap) {
        const z = e.zap;
        if (z.warnSec > 0) { z.warnSec -= dt; if (z.warnSec <= 0) pushFx(f.fx, { k: 'zap', a: { ...z.a }, b: { ...z.b } }); }
        else {
          // Against a body: its front, middle or back in the beam counts.
          const parts = hull ? [hull.a, player, hull.b] : [player];
          if (parts.some(p => distToSeg(p, z.a, z.b) <= ZAP_HALF_W + (hull?.r ?? 0))) {
            // A beam burns for many frames: one flash is enough.
            if (!deflecting(ab)) reach(null); else if (!z.blocked) { z.blocked = true; reach(null); }
          }
          if (decoy && !z.decoyHit && distToSeg(decoy.pos, z.a, z.b) <= ZAP_HALF_W + (hull?.r ?? 0)) { z.decoyHit = true; hitDecoy(ab!); }
          z.beamSec -= dt;
          if (z.beamSec <= 0) { e.zap = undefined; e.cd = spec.everySec; }
        }
      } else if (ready) {
        const d = toward(e.pos, target);
        e.zap = { a: { ...e.pos }, b: { x: e.pos.x + Math.cos(d) * ZAP_LEN_M, y: e.pos.y + Math.sin(d) * ZAP_LEN_M }, warnSec: ZAP_WARN_SEC, beamSec: ZAP_BEAM_SEC };
      }
    }
  }
  // Shots fly in ≤ 1 m steps so they can't skip past you.
  f.bullets = f.bullets.filter(b => {
    const speed = Math.hypot(b.vel.x, b.vel.y);
    let travel = Math.min(speed * dt, b.leftM);
    b.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      b.pos = { x: b.pos.x + (b.vel.x / speed) * st, y: b.pos.y + (b.vel.y / speed) * st };
      b.flownM += st;
      if (hull ? distToHull(b.pos, hull) <= SHOT_SIZE[b.kind] : dist(b.pos, player) <= b.r) { if (reach(b.pos)) return false; }
      else if (ab?.decoy && distToHull(b.pos, hullAt(ab.decoy.pos, ab.decoy.heading)) <= SHOT_SIZE[b.kind]) { hitDecoy(ab); return false; }
    }
    return b.leftM > 0;
  });
  if (f.rockets.length) {
    const lure = ab?.decoy, fake = lure && hullAt(lure.pos, lure.heading), size = NEW.rocketTruck.size;
    stepRockets(f.rockets, dt, r => (lure && dist(r.pos, lure.pos) <= NEW.rocketTruck.rangeM ? lure.pos : player));
    f.rockets = f.rockets.filter(r => {
      const onYou = (hull ? distToHull(r.pos, hull) : dist(r.pos, player)) <= size;
      if (onYou && reach(r.pos)) { if (!deflecting(ab)) pushFx(f.fx, { k: 'rocketDown', pos: { ...r.pos } }); return false; }
      if (fake && ab?.decoy && distToHull(r.pos, fake) <= size) { hitDecoy(ab); pushFx(f.fx, { k: 'rocketDown', pos: { ...r.pos } }); return false; }
      return true;
    });
  }
  if (f.mines.length) stepMines(f, dt, dashing(ab) || !!f.overMines, p => (hull ? distToHull(p, hull) : dist(p, player)), () => { reach(null); });
  f.melons = f.melons.filter(m => {
    m.leftSec -= dt;
    if (m.leftSec > 0) return true;
    pushFx(f.fx, { k: 'land', pos: { ...m.to } });
    if ((hull ? distToHull(m.to, hull) : dist(m.to, player)) <= MELON_R) reach(m.to);
    if (ab?.decoy && dist(m.to, ab.decoy.pos) <= MELON_R) hitDecoy(ab);
    return false;
  });
  if (!hit || f.invulnSec > 0) return { hit: false };
  f.invulnSec = HIT_INVULN_SEC; f.hits += 1;
  pushFx(f.fx, { k: 'hurt', pos: { ...player } });
  return { hit: true };
}

/** A spot beside a road, `minM`–`maxM` from `center` (on the pavement, either side), or null if no road is there. */
export function roadsideSpot(map: MapData, rng: Rng, center: Vec2, minM: number, maxM: number): Vec2 | null {
  const { pts, cells } = roadSamples(map);
  // Only the grid cells the ring can touch; the samples stay in map order, so picks don't depend on the grid.
  const x0 = Math.floor((center.x - maxM) / CELL_M), x1 = Math.floor((center.x + maxM) / CELL_M);
  const y0 = Math.floor((center.y - maxM) / CELL_M), y1 = Math.floor((center.y + maxM) / CELL_M);
  const idx: number[] = [];
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > cells.size) {
    for (let i = 0; i < pts.length; i++) idx.push(i);
  } else {
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) idx.push(...(cells.get(`${cx},${cy}`) ?? []));
    idx.sort((a, b) => a - b);
  }
  const cands = idx.filter(i => { const d = dist(pts[i].p, center); return d >= minM && d <= maxM; }).map(i => pts[i]);
  if (!cands.length) return null;
  const c = cands[Math.floor(rng() * cands.length)], side = rng() < 0.5 ? 1 : -1, off = c.w / 2 + 2.5;
  const at = (m: number) => ({ x: c.p.x - Math.sin(c.dir) * m, y: c.p.y + Math.cos(c.dir) * m });
  // Not inside a house, where your shots couldn't reach it: rather across the street, or closer to it.
  const near = map.areas.filter(a => a.kind === 'building' && Math.abs(a.ring[0].x - c.p.x) < 250 && Math.abs(a.ring[0].y - c.p.y) < 250), free = (p: Vec2) => !near.some(a => pointInRing(p, a.ring));
  for (const m of [off, c.w / 2 + 0.8, c.w / 2 - 0.8, c.w / 4]) for (const s of [side, -side]) if (free(at(m * s))) return at(m * s);
  return at(0);   // (the street runs under one: its middle is open)
}

/** Points every ~10 m along every street (long straight segments would otherwise only offer their middle), once per map. */
const CELL_M = 50;
type RoadSample = { p: Vec2; dir: number; w: number };
const samples = mapCache<MapData, { pts: RoadSample[]; cells: Map<string, number[]> }>();
function roadSamples(map: MapData) {
  const hit = samples.get(map);
  if (hit) return hit;
  const pts: RoadSample[] = [], cells = new Map<string, number[]>();
  for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], n = Math.max(1, Math.round(dist(a, b) / 10)), dir = toward(a, b);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const key = `${Math.floor(p.x / CELL_M)},${Math.floor(p.y / CELL_M)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(pts.length);
      pts.push({ p, dir, w: r.widthM });
    }
  }
  const out = { pts, cells };
  samples.set(map, out);
  return out;
}

/** The solo quests that come with shooters (fights have monsters; races stay fair). */
export const ENEMY_QUESTS: QuestKind[] = ['classic', 'batch', 'combo', 'taxi', 'pup'];
/** What a hit costs in those quests. */
/** In those quests you can take SHOT_LIVES hits (one heart each), then you're knocked out, as in the fights. */
export const SHOT_LIVES = 5, SHOT_MOOD = -15, SHOT_WOBBLE_SEC = 0.6;
const SAFE_START_M = 40, NEAR_M = 150;

/** Shooters for a run at `level`: placed beside roads near the start and the stops, never right on top of the start. */
/**
 * No long quiet stretches: if fewer than `minNear` shooters are within KEEP_NEAR_M of you, ones left far behind
 * (over LEFT_BEHIND_M) are moved to the roadside 80–140 m ahead of you (never within MIN_FROM_YOU_M). Checked every
 * half second; a shooter in the middle of aiming or zapping stays put.
 */
export const KEEP_NEAR_M = 150, LEFT_BEHIND_M = 250, MIN_FROM_YOU_M = 60, MIN_SHOOTERS_NEAR = 2;
const KEEP_EVERY_SEC = 0.5, AHEAD_M = 110;

export function keepNear(f: EnemyField, map: MapData, me: Vec2, heading: number, dt: number, minNear = MIN_SHOOTERS_NEAR): void {
  f.keepSec = (f.keepSec ?? 0) - dt;
  if (f.keepSec > 0) return;
  f.keepSec = KEEP_EVERY_SEC;
  let missing = Math.min(minNear, f.enemies.length) - f.enemies.filter(e => dist(e.pos, me) <= KEEP_NEAR_M).length;
  if (missing <= 0) return;
  const far = f.enemies.filter(e => dist(e.pos, me) > LEFT_BEHIND_M && !e.aim && !e.zap && !e.boss).sort((a, b) => dist(b.pos, me) - dist(a.pos, me));
  const rng = () => rnd(f);
  for (const e of far) {
    if (missing <= 0) break;
    const p = spotAhead(me, heading, rng, (c, lo, hi) => roadsideSpot(map, rng, c, lo, hi));
    if (!p) break;
    if (!roomFor(f, e.kind, p, e)) continue;
    e.pos = p; e.cd = Math.max(e.cd, 1); e.burst = 0; e.ram = undefined; e.wind = undefined; calmHeli(e); e.lay = undefined; missing -= 1;
  }
}

/** A spot about AHEAD_M ahead of you along your heading (or, if nothing's there, anywhere 80–140 m round you), ≥ MIN_FROM_YOU_M away. */
export function spotAhead(me: Vec2, heading: number, rng: Rng, find: (center: Vec2, minM: number, maxM: number) => Vec2 | null): Vec2 | null {
  for (let i = 0; i < 4; i++) {
    const a = heading + (rng() - 0.5) * 1.2, c = { x: me.x + Math.cos(a) * AHEAD_M, y: me.y + Math.sin(a) * AHEAD_M };
    const p = find(c, 0, 35);
    if (p && dist(p, me) >= MIN_FROM_YOU_M && dist(p, me) <= KEEP_NEAR_M) return p;
  }
  const p = find(me, 80, 140);
  return p && dist(p, me) >= MIN_FROM_YOU_M ? p : null;
}

export function fieldForRun(map: MapData, seed: number, level: number, start: Vec2, near: Vec2[]): EnemyField {
  const f = newField(seed, START_GRACE_SEC), rng = createRng(seed ^ 0x2545f491);
  const kinds = kindsForLevel(level), centers = [start, ...near];
  for (let tries = 0; f.enemies.length < countForLevel(level) && tries < 200; tries++) {
    const spot = roadsideSpot(map, rng, centers[Math.floor(rng() * centers.length)], 15, NEAR_M);
    if (spot && dist(spot, start) >= SAFE_START_M) addEnemy(f, kinds[f.enemies.length % kinds.length], spot);
  }
  return f;
}
