import type { Vec2 } from '../map/types';
import { rotateVec } from './view';

/**
 * Where a world point shows on a round radar centred on the player: pixels from the radar's centre.
 * Uses the camera's rotation so it turns with the map in the follow view; out-of-range points sit on the rim.
 */
export function radarBlip(p: Vec2, center: Vec2, camRotation: number, rangeM: number, radiusPx: number): { x: number; y: number; clamped: boolean } {
  const v = rotateVec({ x: p.x - center.x, y: p.y - center.y }, camRotation);
  const d = Math.hypot(v.x, v.y);
  const k = radiusPx / rangeM;
  if (d * k <= radiusPx) return { x: v.x * k, y: v.y * k, clamped: false };
  return { x: (v.x / d) * radiusPx, y: (v.y / d) * radiusPx, clamped: true };
}
