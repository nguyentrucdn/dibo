import type { Vec2 } from '../map/types';
import type { MonsterKind } from './quests/types';

/**
 * How enemies of one kind differ: only looks, except that a golden monster always drops an item. Worked out from the
 * enemy's number (and where it appeared), never from a game's random numbers, so nothing else changes.
 */
export type Skin = 0 | 1 | 2 | 'gold';

/** A well-mixed number in [0, 1) from whole numbers. */
function mix(...ns: number[]): number {
  let h = 0x9e3779b9;
  for (const n of ns) { h = Math.imul(h ^ (n | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return (h >>> 0) / 2 ** 32;
}

/** One of three colours or paints, and a drawn size of 92–108% (hits use the normal size). */
export const lookOf = (id: number): { skin: 0 | 1 | 2; scale: number } =>
  ({ skin: Math.floor(mix(id, 1) * 3) as 0 | 1 | 2, scale: 0.92 + mix(id, 2) * 0.16 });

export const GOLDEN_ONE_IN = 25;
/** Boom bugs must look dangerous, and small ones come from a Splitter. */
const NEVER_GOLDEN: readonly MonsterKind[] = ['king', 'mini', 'boomBug'];
/** Whether a monster appearing at `pos` is a golden one. */
export const goldenAt = (kind: MonsterKind, id: number, pos: Vec2): boolean =>
  !NEVER_GOLDEN.includes(kind) && mix(id, Math.round(pos.x * 10), Math.round(pos.y * 10)) < 1 / GOLDEN_ONE_IN;

export const skinOf = (m: { id: number; golden?: true; skin?: 0 | 1 | 2 }): Skin => (m.golden ? 'gold' : m.skin ?? lookOf(m.id).skin);
