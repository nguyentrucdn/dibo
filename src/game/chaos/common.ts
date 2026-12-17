import type { Road, Vec2 } from '../../map/types';
import type { Vehicle } from '../vehicle';
import type { ChaosEffect, Obstacle } from './types';

export const BUMP_PENALTY_SEC = 2;
export const BUMP_MOOD = -5;
const PLAYER_RADIUS_M = 1.5;
const BUMP_COOLDOWN_SEC = 1;

export const NO_EFFECT: ChaosEffect = { timePenaltySec: 0, moodDelta: 0, bumped: false };
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Contact check with a per-event cooldown so touching an obstacle costs once per second, not per frame. */
export function makeBumper() {
  let cooldown = 0;
  return (dtSec: number, obstacles: Obstacle[], player: Vehicle): ChaosEffect => {
    cooldown = Math.max(0, cooldown - dtSec);
    if (cooldown > 0) return NO_EFFECT;
    const hit = obstacles.some(o => dist(o.pos, player.pos) <= o.radiusM + PLAYER_RADIUS_M);
    if (!hit) return NO_EFFECT;
    cooldown = BUMP_COOLDOWN_SEC;
    return { timePenaltySec: BUMP_PENALTY_SEC, moodDelta: BUMP_MOOD, bumped: true };
  };
}

export const roadLength = (r: Road) =>
  r.pts.slice(1).reduce((s, p, i) => s + dist(p, r.pts[i]), 0);

/** Point and unit direction at distance d along a road polyline (clamped). */
export function pointAlong(r: Road, d: number): { p: Vec2; dir: Vec2 } {
  let left = Math.max(0, d);
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], len = dist(a, b);
    if (left <= len || i + 2 === r.pts.length) {
      const t = len === 0 ? 0 : Math.min(1, left / len);
      const dir = len === 0 ? { x: 1, y: 0 } : { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, dir };
    }
    left -= len;
  }
  return { p: r.pts[0], dir: { x: 1, y: 0 } };
}

/** Distance along the road of the point closest to p. */
export function distanceAlong(r: Road, p: Vec2): number {
  let best = Infinity, at = 0, acc = 0;
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], len = dist(a, b);
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)));
    const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (dist(p, q) < best) { best = dist(p, q); at = acc + t * len; }
    acc += len;
  }
  return at;
}

export function nearestRoad(roads: Road[], p: Vec2): Road | undefined {
  let best: Road | undefined, bd = Infinity;
  for (const r of roads) {
    const d = dist(pointAlong(r, distanceAlong(r, p)).p, p);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
