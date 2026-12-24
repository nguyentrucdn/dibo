import type { Vec2 } from '../map/types';
import type { Enemy, EnemyField, EnemyKind } from './enemies';

/**
 * The numbers for the enemies added to the solo fights (metres, seconds, m/s, radians). Deliveries and matches never
 * have them. (No runtime imports here: enemies.ts reads this table while it loads.)
 */
export const NEW = {
  rammer: { hp: 3, speed: 11, revAtM: 40, revSec: 1, chargeM: 45, chargeSpeed: 32, stallSec: 2, touchM: 1.8, pushM: 6 },
  rocketTruck: { hp: 4, rangeM: 70, everySec: 6, windSec: 0.8, speed: 15, turn: 1.2, flySec: 6, shotDownM: 2, size: 1 },
  shieldTower: { hp: 5, rangeM: 25 },
  helicopter: { hp: 4, rangeM: 45, everySec: 5, speed: 14, keepM: 30, swingRad: 1, swingSec: 14, markSec: 1, stripM: 30, halfW: 2, runSpeed: 30, aheadM: 4, hoverSec: 1.5 },
  minelayer: { hp: 3, speed: 12, aheadM: 50, everySec: 3, armSec: 1, lifeSec: 20, apartM: 15, minesApartM: 12, most: 8, sideM: 2.5, wayM: 2.2, swingRad: 0.7, touchM: 1, shotM: 2, blastM: 5, damage: 3 },
  mole: { hp: 3, speed: 5, riseM: 2, leadSec: 0.9, leadM: 14, minUnderSec: 1.5, underSec: 8, riseSec: 1.5, burstM: 3, dazedSec: 2.5, wallM: 16 },
  witch: { hp: 3, speed: 3, keepM: 30, slackM: 5, reachM: 25, brewSec: 2, harmlessSec: 1 },
  splitter: { hp: 2, speed: 2.4, into: 3 },
  mini: { hp: 1, speed: 4, harmlessSec: 0.6, apartM: 3 },
  boomBug: { hp: 2, speed: 3.5, lightM: 15, fuseSec: 2.5, blastM: 6, damage: 3 },
  beetle: { hp: 4, speed: 2, turn: 1.2, armour: (120 * Math.PI) / 180 },
  /** "Near you", for the caps below. */
  nearM: 150,
};
const NEAR_CAP: Partial<Record<EnemyKind, number>> = { rammer: 2, shieldTower: 1, helicopter: 1, minelayer: 1 };

/** Whether another `kind` may stand at `at`: at most 2 Rammers, 1 Shield tower, 1 Helicopter and 1 Minelayer are ever near you, wherever you are. */
export function roomFor(f: EnemyField, kind: EnemyKind, at: Vec2, except?: Enemy): boolean {
  const cap = NEAR_CAP[kind];
  return cap === undefined || f.enemies.filter(e => e !== except && e.kind === kind && Math.hypot(e.pos.x - at.x, e.pos.y - at.y) <= 2 * NEW.nearM).length < cap;
}

/** The working Shield tower protecting `e`, if any. Towers never protect each other, a giant, a boss or a building, and a frozen one protects nobody. */
export function shieldOf(f: EnemyField, e: Enemy): Enemy | null {
  if (e.kind === 'shieldTower' || e.giant || e.boss || e.site !== undefined || e.tower) return null;
  return f.enemies.find(t => t.kind === 'shieldTower' && !((t.frozenSec ?? 0) > 0) && Math.hypot(t.pos.x - e.pos.x, t.pos.y - e.pos.y) <= NEW.shieldTower.rangeM) ?? null;
}
