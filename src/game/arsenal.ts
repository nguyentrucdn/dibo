import type { Vec2 } from '../map/types';
import { surfaceAt } from '../map/spatial';
import type { Abilities, SkillId } from './abilities';
import { MONSTERS, MONSTER_HIT_R, SHOTS_AT, cooldownFor } from './battle/battle';
import type { Web } from './battle/types';
import type { BShot } from './breakthrough';
import { HIT_INVULN_SEC, type Enemy, type EnemyField } from './enemies';
import { CRAFT, FLIGHT, JET, newFlight, type Craft, type Flight, type FlyKind } from './flight';
import { outOfReach } from './monsterTricks';
import { shootMine, takeBlasts } from './minelayer';
import { anyAbove, flies, highUp, inTheWay, isBuilding, FIRST_AIRSHIP_SEC, FIRST_GIANT_SEC, bodyR, damageTo, isBig, spoils } from './bosses';
import { pushFx, type Fx } from './fx';
import { shieldOf } from './newEnemies';
import { shootRocket } from './rockets';
import { WEAPON, loadedSpecial, replacesGun, swapSpecial, type Hole, type Power, type SpecialKind, type WeaponKind } from './weaponData';
import { STRINGS } from '../strings';
import type { Poof, QuestEnv } from './quests/types';
import { tailAt } from './skyMonsters';
import { clonks, hurtStreetMonster, monsterAt, type StreetCtx, type StreetMonster } from './streetMonsters';

/**
 * Survival's arsenal: the vehicle ladder (scooter → car → IFV → MBT → Gunship), the gun, missiles and bombs, and the
 * 10-second boosts. Plain data, stepped by pure functions (Survival's quest calls them each tick).
 */
export type TierId = 'scooter' | 'car' | 'ifv' | 'mbt' | 'gunship';
export const TIERS: TierId[] = ['scooter', 'car', 'ifv', 'mbt', 'gunship'];
export type TierDef = { name: string; /** 'a' or 'an', for the drop-back banner (an IFV, an MBT). */ article: string; hearts: number; speed: number; power: number; fireMul: number; /** How far its gun shoots (m); the Tesla goes by it too. */ rangeM: number; crushTier: number;
  /** Glides over water; and over mines and webs too; its dash is a jump that slams down; it shoots plasma balls. */ hovers?: true; skims?: true; stomps?: true; balls?: true;
  /** 3D Survival's aircraft: how it flies, what it can do besides shoot, and where its guns are (m to each side). */ fly?: { speed: number; cruise?: number; turn?: number; accel?: number }; craft?: Craft; guns?: number[]; look?: SkyLook };
export type SkyLook = 'heli' | 'jet' | 'racer' | 'star' | 'stealth' | 'nova' | 'saucer';
export const SURVIVAL_TIERS: Record<TierId, TierDef> = {
  scooter: { name: 'Scooter', article: 'a', hearts: 3, speed: 1.25, power: 1, fireMul: 0.8, rangeM: 55, crushTier: 0 },
  car: { name: 'Car', article: 'a', hearts: 4, speed: 1.15, power: 1, fireMul: 1, rangeM: 60, crushTier: 0 },
  ifv: { name: 'IFV', article: 'an', hearts: 6, speed: 0.9, power: 2, fireMul: 0.7, rangeM: 65, crushTier: 0 },
  mbt: { name: 'MBT', article: 'an', hearts: 9, speed: 0.7, power: 3, fireMul: 1.4, rangeM: 75, crushTier: 1 },
  gunship: { name: 'Gunship', article: 'a', hearts: 6, speed: FLIGHT.speed, power: 2, fireMul: 0.6, rangeM: 80, crushTier: 0 },
};

/** The sci-fi ride you can have instead, on the same step of the ladder. */
export const SCIFI_TIERS: Partial<Record<TierId, TierDef>> = {
  car: { name: 'Hoverbike', article: 'a', hearts: 3, speed: 1.4, power: 1, fireMul: 1, rangeM: 60, crushTier: 0, hovers: true, skims: true },
  ifv: { name: 'Mech', article: 'a', hearts: 6, speed: 0.75, power: 2, fireMul: 0.7, rangeM: 65, crushTier: 0, stomps: true },
  mbt: { name: 'Hover tank', article: 'a', hearts: 9, speed: 0.75, power: 3, fireMul: 1.4, rangeM: 75, crushTier: 0, hovers: true, balls: true },
  gunship: { name: 'Starfighter', article: 'a', hearts: 5, speed: CRAFT.star.speed, power: 2, fireMul: 0.9, rangeM: 80, crushTier: 0 },
};
const air = (look: SkyLook, name: string, hearts: number, power: number, fireMul: number, rangeM: number, craft: Craft, guns: number[], fly: NonNullable<TierDef['fly']>): TierDef => ({ look, name, article: 'a', hearts, power, fireMul, rangeM, craft, guns, fly, speed: fly.speed, crushTier: 0 });
/**
 * 3D Survival's ladder: a helicopter, then at each step one of two aircraft (the second is the 🌟 disc). The Jet drops
 * bombs through a dash, the Racer turns on the spot, and the Saucer grabs small enemies and throws them.
 */
export const SKY_RIDES: [TierDef, TierDef?][] = [
  [air('heli', 'Helicopter', 4, 1, 0.8, 60, 'heli', [0], { speed: 1.2, turn: 0.9, accel: 1.8 })],
  [air('jet', 'Jet', 4, 1, 0.7, 65, 'jet', [0], { speed: 1.55, cruise: 0.6, turn: 0.7, accel: 2.2 }), air('racer', 'Racer', 4, 1, 0.55, 65, 'star', [0], { speed: 1.35, cruise: 0.45, turn: 1.15, accel: 2.2 })],
  [air('star', 'Starfighter', 5, 1, 0.8, 70, 'star', [-1.6, 1.6], { speed: 1.5, cruise: 0.6, turn: 0.8, accel: 2 }), air('stealth', 'Stealth wing', 5, 2, 0.75, 70, 'star', [0], { speed: 1.75, cruise: 0.6, turn: 0.8, accel: 2.4 })],
  [air('nova', 'Nova', 7, 2, 0.75, 80, 'star', [-2, 2], { speed: 1.65, cruise: 0.5, turn: 0.95, accel: 3 }), air('saucer', 'Saucer', 7, 3, 0.7, 80, 'ufo', [0], { speed: 1.4, turn: 2.2, accel: 4 })],
];
/** Its upgrades come sooner: the first after this long, then the next ones. */
export const SKY_FIRST_UPGRADE_SEC = 25, SKY_UPGRADE_SEC = 60;
/** The top step of your ladder. */
export const topTier = (a: Pick<Arsenal, 'sky'>): number => (a.sky ? SKY_RIDES : TIERS).length - 1;
/** Seconds at this step before the next upgrade comes. */
export const upgradeAfter = (a: Pick<Arsenal, 'sky' | 'tier'>): number => (a.sky ? (a.tier ? SKY_UPGRADE_SEC : SKY_FIRST_UPGRADE_SEC) : a.tier ? UPGRADE_AFTER_SEC : FIRST_UPGRADE_SEC);

/** The ride on a step of the ladder, if there is one. */
export const rideAt = (tier: number, scifi: boolean, sky?: true): TierDef | undefined => (sky ? SKY_RIDES[tier]?.[scifi ? 1 : 0] : TIERS[tier] ? (scifi ? SCIFI_TIERS[TIERS[tier]] : SURVIVAL_TIERS[TIERS[tier]]) : undefined);
/** Nothing in it for you: a swap disc you've used, or one with nothing to swap (the others may still want it). */
export const spent = (a: Pick<Arsenal, 'tier' | 'swapped'>, it: ArsItem): boolean => it.kind === 'swap' && (!hasScifi(a.tier) || a.swapped === it.id);
export const hasScifi = (tier: number, sky?: true): boolean => !!rideAt(tier, true, sky);

export type ArsItemKind = 'repair' | 'weapon' | 'missiles' | 'bombs' | 'armour' | 'speed' | 'rapid' | 'upgrade' | 'scifi' | 'swap' | FlyKind | WeaponKind | SkillId;
/** `pair`: two to choose from; taking one takes the other away. */
export type ArsItem = { id: number; kind: ArsItemKind; pos: Vec2; pair?: number; /** A swap disc: how many more players it is for. */ left?: number };
/** Seconds left on each boost (0 = off). */
export type Boosts = { armour: number; speed: number; rapid: number };
export type Missile = { pos: Vec2; dir: Vec2; leftM: number };
export type Bomb = { pos: Vec2; fuse: number; /** The jet's: smaller. */ jet?: true };
/** What the UFO's beam has hold of (a machine's id or a monster's), then where it's throwing it. */
export type Grab = { e?: number; m?: number; sec: number; at: Vec2; to?: Vec2 };

export type Arsenal = {
  /** Index into TIERS. */
  tier: number; hearts: number; gun: number;
  /** 3D Survival: you climb SKY_RIDES instead, always in the air. */
  sky?: true;
  /** Which steps of the ladder you have the sci-fi ride on. */
  scifi: boolean[];
  /** The swap disc you used last (each is for once). */
  swapped: number;
  /** The UFO's beam: what it holds, and the seconds until it can again. The jet's bombs dropped this dash. */
  grab: Grab | null; grabCd: number; carpet: number;
  /** Hovering over water just now: what's after you flies out to you, and your shots pass over everything. */
  wet: boolean; /** The Mech is in mid-jump. */ jumping: boolean;
  missiles: number; bombs: number; holes: number; special: SpecialKind;
  /** The sci-fi weapon you have for now, how far its laser reaches this moment (0: off), and black holes at work. */
  power: Power | null; beam: number; holeList: Hole[];
  /** Seconds to the next weapon disc (it waits while one is out), and the discs' own random numbers. */
  weaponIn: number; weaponSeed: number;
  boosts: Boosts;
  air: Flight;
  /** Seconds spent at the current tier (the upgrade crate comes at UPGRADE_AFTER_SEC). */
  tierSec: number;
  /** Seconds to the next street item, and to the next skill disc (it waits while one is out). */
  streetIn: number; skillIn: number;
  items: ArsItem[]; shots: BShot[]; missileList: Missile[]; bombList: Bomb[]; poofs: Poof[];
  fireCd: number; kills: number; nextId: number; seed: number;
  /** What happened, for effects and sound only. */
  fx: Fx[];
  /** Monsters in the streets, spiders' webs and how long one still holds you, seconds to the next monster, and their own random numbers. */
  monsters: StreetMonster[]; webs: Web[]; stuckSec: number; monsterIn: number; monsterSeed: number;
  /** Coins for giants and bosses; what fell, waiting for its items to be put on a street; when the next ones come (s into the run) and how many Airships have come. */
  bonus: number; fallen: { pos: Vec2; items: number; boss: boolean; /** Weapon discs on top. */ arms?: number; /** For how many players there's a disc that swaps your ride for the sci-fi one. */ swaps?: number }[]; giantAt: number; airshipAt: number; airships: number;
  /** An upgrade or drop-back message; a new object each time, cleared after BANNER_SEC. */
  banner: { text: string; sec: number } | null;
};

export const BOOST_SEC = 10, UPGRADE_AFTER_SEC = 75, /** The first one, off the scooter. */ FIRST_UPGRADE_SEC = 45, AMMO_CAP = 9, AMMO_PER_ITEM = 3, GUN_MAX = 4;
/** Skill discs: the first comes early, the next this long after you take one. */
export const SKILL_FIRST_SEC = 10, SKILL_EVERY_SEC = 30;
/** Survival's first monster comes after a while (then one every `monsterEvery` seconds). */
export const MONSTER_FIRST_SEC = 70;
export const SPEED_BOOST = 1.4, BANNER_SEC = 1.5, STREET_ITEM_SEC = 20;

export const DROP_WEIGHTS: [ArsItemKind, number][] = [
  ['repair', 25], ['weapon', 20], ['missiles', 15], ['bombs', 15], ['armour', 10], ['speed', 8], ['rapid', 7],
];
const WEIGHT_SUM = DROP_WEIGHTS.reduce((s, [, w]) => s + w, 0);

/** The item for a random number in [0, 1). */
export function rollItem(r: number): ArsItemKind {
  let x = r * WEIGHT_SUM;
  for (const [k, w] of DROP_WEIGHTS) { if (x < w) return k; x -= w; }
  return DROP_WEIGHTS[DROP_WEIGHTS.length - 1][0];
}

export const tierDef = (a: Pick<Arsenal, 'tier' | 'scifi' | 'sky'>): TierDef => (a.sky ? rideAt(a.tier, !!a.scifi[a.tier], true) ?? SKY_RIDES[a.tier][0] : a.scifi[a.tier] && SCIFI_TIERS[TIERS[a.tier]]) || SURVIVAL_TIERS[TIERS[a.tier]];
/** What you're flying, if you are. */
export const craftOf = (a: Pick<Arsenal, 'tier' | 'scifi' | 'air' | 'sky'>): Craft | null => (!a.air.up || a.air.hop ? null : a.sky ? tierDef(a).craft! : TIERS[a.tier] === 'gunship' ? (a.scifi[a.tier] ? 'star' : 'heli') : a.air.craft);

export const newArsenal = (seed: number): Arsenal => ({
  tier: 0, scifi: [], swapped: 0, grab: null, grabCd: 0, carpet: 0, wet: false, jumping: false, hearts: SURVIVAL_TIERS.scooter.hearts, gun: 1, missiles: 0, bombs: 0, holes: 0, special: 'missiles',
  power: null, beam: 0, holeList: [], weaponIn: WEAPON.firstSec, weaponSeed: (seed ^ 0x1b873593) >>> 0 || 1,
  boosts: { armour: 0, speed: 0, rapid: 0 }, air: newFlight(), tierSec: 0, streetIn: STREET_ITEM_SEC, skillIn: SKILL_FIRST_SEC,
  items: [], shots: [], missileList: [], bombList: [], poofs: [],
  fireCd: 0, kills: 0, nextId: 1, seed: seed >>> 0 || 1, fx: [], banner: null,
  monsters: [], webs: [], stuckSec: 0, monsterIn: MONSTER_FIRST_SEC, bonus: 0, fallen: [], giantAt: FIRST_GIANT_SEC, airshipAt: FIRST_AIRSHIP_SEC, airships: 0, monsterSeed: (seed ^ 0x5f356495) >>> 0 || 1,
});

/** Move to `tier` with full hearts and a fresh 75 s clock; the banner says whether it was up or down. `scifi`: up to its sci-fi ride. */
export function setTier(a: Arsenal, tier: number, scifi = false): void {
  const from = tierDef(a), up = tier > a.tier;
  a.tier = Math.max(0, Math.min(topTier(a), tier));
  if (up) a.scifi = TIERS.map((_, i) => (i === a.tier ? scifi && hasScifi(i, a.sky) : !!a.scifi[i]));
  const to = tierDef(a);
  a.hearts = to.hearts; a.tierSec = 0;
  a.banner = { text: up ? `${to.name}!` : `Lost the ${from.name} — back to ${to.article} ${to.name}`, sec: BANNER_SEC };
}

/** A hit: armour blocks it; otherwise a heart, and at none you drop back a tier (or, on the scooter, it's over). */
export function hurtArsenal(a: Arsenal, pos: Vec2): 'ok' | 'dropped' | 'dead' {
  if (a.boosts.armour > 0) { pushFx(a.fx, { k: 'block', pos: { ...pos } }); return 'ok'; }
  a.hearts = Math.max(0, a.hearts - 1);
  if (a.hearts > 0) return 'ok';
  if (a.tier === 0) return 'dead';
  setTier(a, a.tier - 1);
  return 'dropped';
}

export function pickUp(a: Arsenal, kind: Exclude<ArsItemKind, SkillId>): void {
  switch (kind) {
    case 'repair': a.hearts = Math.min(tierDef(a).hearts, a.hearts + 1); break;
    case 'weapon': a.gun = Math.min(GUN_MAX, a.gun + 1); break;
    case 'missiles': a.missiles = Math.min(AMMO_CAP, a.missiles + AMMO_PER_ITEM); break;
    case 'bombs': a.bombs = Math.min(AMMO_CAP, a.bombs + AMMO_PER_ITEM); break;
    case 'upgrade': if (a.tier < topTier(a)) setTier(a, a.tier + 1); break;
    case 'scifi': if (a.tier < topTier(a)) setTier(a, a.tier + 1, true); break;
    case 'swap':
      a.scifi = TIERS.map((_, i) => (i === a.tier ? !a.scifi[i] && hasScifi(i) : !!a.scifi[i]));
      a.hearts = Math.min(a.hearts, tierDef(a).hearts); a.banner = { text: `${tierDef(a).name}!`, sec: BANNER_SEC };
      break;
    case 'fly': case 'jet': case 'ufo': a.air.sec = FLIGHT.sec; a.air.craft = kind === 'fly' ? 'heli' : kind; break;
    case 'laser': case 'tesla': case 'drones': case 'holes':
      if (kind === 'holes') a.holes = Math.min(WEAPON.holes.most, a.holes + 1); else a.power = { kind, sec: WEAPON[kind].sec, cd: 0 };
      a.weaponIn = WEAPON.againSec;
      a.banner = { text: STRINGS.weaponName[kind], sec: BANNER_SEC };
      break;
    // Boosts restart at 10 s; they never add up.
    default: a.boosts[kind] = BOOST_SEC;
  }
}

/** Runs the clocks: boosts, the time at this tier, and the banner. */
export function tickBoosts(a: Arsenal, dt: number): void {
  for (const k of ['armour', 'speed', 'rapid'] as const) a.boosts[k] = Math.max(0, a.boosts[k] - dt);
  a.tierSec += dt;
  if (a.banner) { a.banner.sec -= dt; if (a.banner.sec <= 0) a.banner = null; }
}

/** Driving: the tier's speed, ×1.4 while the speed boost lasts. */
export const arsenalMods = (a: Arsenal) => {
  const craft = craftOf(a), t = tierDef(a);
  return { speedMul: (craft ? (t.fly ?? CRAFT[craft]).speed : t.speed) * (a.boosts.speed > 0 ? SPEED_BOOST : 1), grip: 1, air: a.air.up, glide: a.air.glide, ...(craft ? { fly: t.fly ?? CRAFT[craft] } : t.hovers ? { hover: true } : {}) };
};
/** In the air, or out over water. */
export const aloft = (a: Pick<Arsenal, 'air' | 'wet'>) => a.air.up || a.wet;
export const isGunship = (a: Arsenal) => !!a.sky || TIERS[a.tier] === 'gunship';
/** What you drive over at speed (nothing from the air). */
export const crushTier = (a: Arsenal) => (a.air.up ? 0 : tierDef(a).crushTier);

// ── Combat ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const MISSILE_DMG = 6, MISSILE_R = 6, MISSILE_SEEK_M = 80, BOMB_DMG = 8, BOMB_R = 12, BOMB_FUSE_SEC = 1.5, BOMB_TOUCH_M = 3;
export const DROP_CHANCE = 0.4;
/** The Hover tank's plasma balls, next to ordinary goo: how often, how strong, and how far they burst. */
export const BALL = { speed: 26, every: 2, power: 1.8, r: 5 };
const SHOT_SPEED = 40, MUZZLE_M = 3, SPREAD = 0.14, HIT_R = 3, CLEAR_M = 3, POOF_SEC = 0.5;
const MISSILE_SPEED = 50, MISSILE_TURN = 4, MISSILE_RANGE_M = 80;

/** `special`: SPECIAL tapped this frame. `swap`: SPECIAL held long enough to switch the loaded special. */
export type ArsCtx = { pos: Vec2; heading: number; fire: boolean; special: boolean; swap: boolean; speed?: number; abilities?: Abilities };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
/** The arsenal's own random numbers. */
export const arsRnd = (a: Arsenal) => { a.seed = (Math.imul(a.seed, 1103515245) + 12345) >>> 0; return a.seed / 2 ** 32; };

/** A shooter destroyed: counted, a boom, and sometimes an item where it stood. */
export function killShooter(a: Arsenal, f: EnemyField, e: Enemy): void {
  f.enemies = f.enemies.filter(x => x !== e);
  a.kills += 1;
  if (isBig(e)) {
    const { coins, items } = spoils(e);
    a.bonus += coins; a.fallen.push({ pos: { ...e.pos }, items, boss: !!e.boss });
    pushFx(a.fx, { k: 'bigDown', pos: { ...e.pos }, kind: e.kind, boss: !!e.boss });
    return;
  }
  if (isBuilding(e)) { pushFx(a.fx, { k: 'bigDown', pos: { ...e.pos }, kind: e.kind, boss: false }); return; }
  a.poofs.push({ pos: { ...e.pos }, ttl: POOF_SEC });
  pushFx(a.fx, { k: 'boom', pos: { ...e.pos } });
  if (arsRnd(a) < DROP_CHANCE) a.items.push({ id: a.nextId++, kind: rollItem(arsRnd(a)), pos: { ...e.pos } });
}

/** A shooter takes `n` hit points of damage, unless a Shield tower protects it. */
export function damageShooter(a: Arsenal, f: EnemyField, e: Enemy, n: number, shielded = !!shieldOf(f, e)) {
  if (shielded || e.locked) { pushFx(a.fx, { k: 'shielded', pos: { ...e.pos } }); return; }
  e.idle = undefined;   // that wakes it
  e.hp = (e.hp ?? 1) - damageTo(e, n);
  if (e.hp <= 0) killShooter(a, f, e);
  else pushFx(a.fx, { k: 'ding', pos: { ...e.pos } });
}

/** What monsters need to know about you, and what happens when one gets you or you get it. */
export const streetCtx = (a: Arsenal, f: EnemyField, ctx: ArsCtx): StreetCtx => ({
  pos: ctx.pos, heading: ctx.heading, speed: ctx.speed ?? 0, crushTier: crushTier(a), ab: ctx.abilities, air: aloft(a), skims: !a.air.up && !!tierDef(a).skims,
  // Out of hearts on the scooter: it's over, nothing more to lose.
  safe: () => f.invulnSec > 0 || a.hearts <= 0,
  hurtYou: () => {
    f.invulnSec = HIT_INVULN_SEC;
    if (a.boosts.armour <= 0) pushFx(a.fx, { k: 'hurt', pos: { ...ctx.pos } });
    hurtArsenal(a, ctx.pos);
  },
  killed: (m, drops) => {
    a.kills += 1;
    if (m.golden || (drops && MONSTERS[m.kind].tier >= 2 && arsRnd(a) < DROP_CHANCE)) a.items.push({ id: a.nextId++, kind: rollItem(arsRnd(a)), pos: { ...m.pos } });
  },
});

/** Everything within `r` of `pos` takes `dmg` (each kill rolls its own drop). `high`: one in the air feels it too (a missile; not a bomb on the ground). */
export function blast(a: Arsenal, f: EnemyField, pos: Vec2, r: number, dmg: number, street: StreetCtx, high = true) {
  pushFx(a.fx, { k: 'blast', pos: { ...pos }, r });
  shootMine(f, pos, r);
  // Who's protected is settled before anyone is hurt: a tower falling in this blast still covered its machines.
  const hit = f.enemies.filter(x => (high || !flies(x)) && inTheWay(x) && dist(x.pos, pos) <= r + bodyR(x) - HIT_R).map(e => ({ e, shielded: !!shieldOf(f, e) }));
  // (Whatever bursts on the edge of a big one, or on a Serpent's tail, has reached it.)
  const soft = a.monsters.filter(m => !outOfReach(m) && (dist(m.pos, pos) <= r + MONSTER_HIT_R * Math.max(0, MONSTERS[m.kind].size - 1) || tailAt(m, pos, r)));
  for (const { e, shielded } of hit) damageShooter(a, f, e, dmg, shielded);
  // A Boom bug going off may have taken the next one already.
  for (const m of soft) if (a.monsters.includes(m)) hurtStreetMonster(a, m, dmg, street);
}

function nearestTarget(a: Arsenal, f: EnemyField, p: Vec2, maxM: number): { pos: Vec2 } | null {
  let best: { pos: Vec2 } | null = null, bd = maxM;
  for (const e of [...f.enemies.filter(e => !e.locked), ...a.monsters.filter(m => m.kind !== 'mole' || !outOfReach(m))]) { const d = dist(e.pos, p); if (d <= bd) { bd = d; best = e; } }
  return best;
}

/** Fires the loaded special (or another kind if it's empty). */
function fireSpecial(a: Arsenal, ctx: ArsCtx, solid: (p: Vec2) => boolean) {
  const kind = loadedSpecial(a);
  if (a[kind] <= 0) return;
  a[kind] -= 1;
  const dir = { x: Math.cos(ctx.heading), y: Math.sin(ctx.heading) };
  if (kind === 'missiles') {
    const pos = { x: ctx.pos.x + dir.x * MUZZLE_M, y: ctx.pos.y + dir.y * MUZZLE_M };
    a.missileList.push({ pos, dir, leftM: MISSILE_RANGE_M });
    pushFx(a.fx, { k: 'launch', pos: { ...pos }, dir: ctx.heading });
  } else if (kind === 'bombs') a.bombList.push({ pos: { ...ctx.pos }, fuse: BOMB_FUSE_SEC });
  else {
    // As far ahead as it goes, or to just before a wall.
    let pos = { ...ctx.pos };
    for (let m = 1; m <= WEAPON.holes.throwM; m++) { const q = { x: ctx.pos.x + dir.x * m, y: ctx.pos.y + dir.y * m }; if (!aloft(a) && m > CLEAR_M && solid(q)) break; pos = q; }
    a.holeList.push({ from: { ...ctx.pos }, pos, flySec: WEAPON.holes.flySec, sec: WEAPON.holes.pullSec });
    pushFx(a.fx, { k: 'launch', pos: { ...ctx.pos }, dir: ctx.heading });
  }
}

/** One step of Survival's fighting: the gun, missiles and bombs, hits, kills and drops. */
export function stepCombat(a: Arsenal, f: EnemyField, dt: number, env: QuestEnv, ctx: ArsCtx): void {
  const solid = (p: Vec2) => { const t = surfaceAt(env.index, p); return t === 'building' || t === 'water'; };
  const t = tierDef(a), street = streetCtx(a, f, ctx);
  a.poofs = a.poofs.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
  if (ctx.swap) swapSpecial(a);
  if (ctx.special) fireSpecial(a, ctx, solid);
  // The gun: Breakthrough's spread and cooldowns, times the tier's fire rate (twice as fast while rapid lasts).
  a.fireCd = Math.max(0, a.fireCd - dt);
  if (ctx.fire && a.fireCd === 0 && !replacesGun(a.power)) {
    const n = SHOTS_AT[a.gun] ?? 1, balls = !a.air.up && t.balls;
    for (let i = 0; i < n; i++) {
      const ang = ctx.heading + (i - (n - 1) / 2) * SPREAD, dir = { x: Math.cos(ang), y: Math.sin(ang) };
      // The Starfighter has a gun under each wing.
      for (const o of t.guns ?? (craftOf(a) === 'star' ? [-2.5, 2.5] : [0]))
        a.shots.push({ pos: { x: ctx.pos.x + dir.x * MUZZLE_M - dir.y * o, y: ctx.pos.y + dir.y * MUZZLE_M + dir.x * o }, dir, leftM: t.rangeM, power: t.power * (balls ? BALL.power : 1), big: a.gun >= 4, flownM: 0, ...(balls ? { ball: true as const } : {}) });
    }
    a.fireCd = cooldownFor(a.gun) * t.fireMul * (balls ? BALL.every : 1) * (a.boosts.rapid > 0 ? 0.5 : 1);
    pushFx(a.fx, { k: 'shoot', pos: { x: ctx.pos.x + Math.cos(ctx.heading) * MUZZLE_M, y: ctx.pos.y + Math.sin(ctx.heading) * MUZZLE_M }, dir: ctx.heading });
  }
  // Goo flies in ≤ 1 m steps: it splats on buildings and shooters.
  const above = aloft(a), overRoofs = anyAbove(f.enemies, ctx.pos);
  a.shots = a.shots.filter(s => {
    // A ball bursts on whatever it meets, and at the end of its way.
    const burst = () => { if (s.ball) blast(a, f, s.pos, BALL.r, s.power, street); return false; };
    let travel = Math.min((s.ball ? BALL.speed : SHOT_SPEED) * dt, s.leftM);
    s.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      s.pos = { x: s.pos.x + s.dir.x * st, y: s.pos.y + s.dir.y * st }; s.flownM += st;
      // Goo flies on over a roof while something flies near you, but then it can only hit that.
      // From the air it passes over everything and hits whatever it meets.
      if (above) s.high = false;
      else if (overRoofs && s.flownM > CLEAR_M && solid(s.pos)) s.high = true;
      else if (s.flownM > CLEAR_M && solid(s.pos)) { pushFx(a.fx, { k: 'splash', pos: { ...s.pos }, dir: Math.atan2(s.dir.y, s.dir.x) }); return burst(); }
      if (!s.high && (shootRocket(f, s.pos) || shootMine(f, s.pos))) return burst();
      const mon = s.high ? undefined : monsterAt(a, s.pos);
      if (mon && s.ball) return burst();
      if (mon) { if (!clonks(a, mon, s.dir)) hurtStreetMonster(a, mon, s.power, street); return false; }
      const e = f.enemies.find(x => (!s.high || highUp(x)) && inTheWay(x) && dist(x.pos, s.pos) <= bodyR(x));
      if (e && s.ball) return burst();
      if (e) { damageShooter(a, f, e, s.power); return false; }
    }
    return s.leftM > 0 || burst();
  });
  // Missiles turn toward the nearest shooter in reach, and go off on contact, on a wall, or at the end of their range.
  a.missileList = a.missileList.filter(m => {
    const target = nearestTarget(a, f, m.pos, MISSILE_SEEK_M);
    // After one in the air it flies over the roofs too.
    const overAir = !!target && f.enemies.some(e => e === target && highUp(e));
    if (target) {
      const want = Math.atan2(target.pos.y - m.pos.y, target.pos.x - m.pos.x), have = Math.atan2(m.dir.y, m.dir.x);
      const diff = Math.atan2(Math.sin(want - have), Math.cos(want - have));
      const ang = have + Math.max(-MISSILE_TURN * dt, Math.min(MISSILE_TURN * dt, diff));
      m.dir = { x: Math.cos(ang), y: Math.sin(ang) };
    }
    let travel = Math.min(MISSILE_SPEED * dt, m.leftM);
    m.leftM -= travel;
    while (travel > 0) {
      const st = Math.min(1, travel); travel -= st;
      m.pos = { x: m.pos.x + m.dir.x * st, y: m.pos.y + m.dir.y * st };
      if ((solid(m.pos) && !overAir && !above) || f.enemies.some(x => inTheWay(x) && dist(x.pos, m.pos) <= bodyR(x)) || monsterAt(a, m.pos)) { blast(a, f, m.pos, MISSILE_R, MISSILE_DMG, street); return false; }
    }
    if (m.leftM <= 0) { blast(a, f, m.pos, MISSILE_R, MISSILE_DMG, street); return false; }
    return true;
  });
  // Bombs: off when the fuse runs out or a shooter comes within reach.
  a.bombList = a.bombList.filter(b => {
    b.fuse -= dt;
    if (b.fuse > 0 && !f.enemies.some(x => !flies(x) && !x.locked && dist(x.pos, b.pos) <= BOMB_TOUCH_M + bodyR(x) - HIT_R) && !a.monsters.some(x => !outOfReach(x) && dist(x.pos, b.pos) <= BOMB_TOUCH_M)) return true;
    if (b.jet) blast(a, f, b.pos, JET.blastR, JET.dmg, street, false); else blast(a, f, b.pos, BOMB_R, BOMB_DMG, street, false);
    return false;
  });
  takeBlasts(f, () => a.monsters, (m, n) => hurtStreetMonster(a, m, n, street));
}
