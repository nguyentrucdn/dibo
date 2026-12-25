import type { Vec2 } from '../map/types';

/**
 * Survival's and Destroy the HQ's sci-fi weapons: the numbers and what is kept about them (no imports that run, so
 * arsenal.ts can use it; weapons.ts makes them work). Seconds, metres, m/s and hit points.
 */
export type PowerKind = 'laser' | 'tesla' | 'drones';
export type WeaponKind = PowerKind | 'holes';
export const WEAPON_KINDS: WeaponKind[] = ['laser', 'tesla', 'drones', 'holes'];

/** `mul`: how strong it is next to the gun you have. */
export const WEAPON = {
  firstSec: 25, againSec: 40, minM: 40, maxM: 110,
  laser: { sec: 12, rangeM: 45, halfW: 0.8, tickSec: 0.12, mul: 1.3 },
  /** `rangeM`: on a ride whose gun shoots 60 m; more or less with others, in proportion. */
  tesla: { sec: 12, rangeM: 32, coneRad: 1, jumpM: 15, jumps: 3, fade: 0.7, everySec: 0.35, mul: 0.9 },
  drones: { sec: 15, rangeM: 35, orbitM: 9, turn: 2.4, everySec: 0.45, power: 0.5 },
  holes: { most: 3, throwM: 25, flySec: 0.35, r: 18, pullSec: 1.5, pull: 14, eatM: 3, blastR: 12, dmg: 10 },
};

/** The weapon you've picked up, and how long you still have it. `cd`: until its drones fire again. */
export type Power = { kind: PowerKind; sec: number; cd: number };
/** A black hole: flying to `pos` for `flySec`, then pulling for `sec`. */
export type Hole = { from: Vec2; pos: Vec2; flySec: number; sec: number };

/** Laser and Tesla fire instead of the gun; the drones shoot beside it. */
export const replacesGun = (p: Power | null): boolean => p?.kind === 'laser' || p?.kind === 'tesla';

export type SpecialKind = 'missiles' | 'bombs' | 'holes';
const SPECIALS: SpecialKind[] = ['missiles', 'bombs', 'holes'];
type Ammo = Record<SpecialKind, number> & { special: SpecialKind };
const after = (a: Ammo, from: SpecialKind): SpecialKind | undefined => {
  const i = SPECIALS.indexOf(from);
  return [1, 2].map(k => SPECIALS[(i + k) % SPECIALS.length]).find(k => a[k] > 0);
};
/** What X fires now: the one you chose, or the next you have any of. */
export const loadedSpecial = (a: Ammo): SpecialKind => (a[a.special] > 0 ? a.special : after(a, a.special) ?? a.special);
/** Holding X: the next one you have any of. */
export function swapSpecial(a: Ammo): void { const now = loadedSpecial(a); a.special = after(a, now) ?? now; }
