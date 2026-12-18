import type { Vec2 } from '../map/types';

/** Map = north-up with look-ahead; follow = heading-up, scooter centred (navigation-app style). */
export type ViewMode = 'map' | 'follow';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Camera rotation that puts the scooter's heading at the top of the screen. */
export const followRotation = (heading: number) => wrap(-Math.PI / 2 - heading);

/** Ease an angle toward a target by fraction k, the short way round. */
export const smoothAngle = (cur: number, target: number, k: number) => wrap(cur + wrap(target - cur) * k);

export const rotateVec = (v: Vec2, a: number): Vec2 => ({
  x: v.x * Math.cos(a) - v.y * Math.sin(a),
  y: v.x * Math.sin(a) + v.y * Math.cos(a),
});

/** Screen position of a world point for a camera centred on `mid` with this rotation and zoom. */
export function worldToScreen(p: Vec2, mid: Vec2, rotation: number, zoom: number, w: number, h: number): Vec2 {
  const r = rotateVec({ x: (p.x - mid.x) * zoom, y: (p.y - mid.y) * zoom }, rotation);
  return { x: w / 2 + r.x, y: h / 2 + r.y };
}

/** A label's rotation along its street, flipped if needed so it never reads upside down on screen. */
export function uprightAngle(base: number, camRotation: number): number {
  const onScreen = wrap(base + camRotation);
  return Math.abs(onScreen) > Math.PI / 2 ? base + Math.PI : base;
}
