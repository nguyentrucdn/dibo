import type { Vec2 } from '../../../map/types';

/** Round a vehicle: its nose, tail, corners and sides (ahead, to the right; m). */
const ROUND = [[3.2, 0], [-3, 0], [2.6, 1.5], [2.6, -1.5], [0, 1.6], [0, -1.6], [-2.4, 1.5], [-2.4, -1.5]] as const;
/** At most this far from where the rules have it. */
export const NUDGE_M = 2.4;
/**
 * The rules keep only a vehicle's middle out of the houses, so its nose or side can be in a wall. On the flat map that
 * hardly showed; here it is drawn a little way off, out of the wall. (0, 0) where there is room.
 */
export function nudge(p: Vec2, heading: number, solid: (p: Vec2) => boolean): Vec2 {
  const c = Math.cos(heading), s = Math.sin(heading), off = { x: 0, y: 0 };
  for (let k = 0; k < 4; k++) {
    const at = { x: p.x + off.x, y: p.y + off.y }; let x = 0, y = 0, n = 0;
    for (const [a, b] of ROUND) { const d = { x: c * a - s * b, y: s * a + c * b }; if (solid({ x: at.x + d.x, y: at.y + d.y })) { const l = Math.hypot(d.x, d.y); x -= d.x / l; y -= d.y / l; n++; } }
    const l = Math.hypot(x, y); if (!n || l < 0.1) break;
    const next = { x: off.x + (x / l) * 0.6, y: off.y + (y / l) * 0.6 }; if (Math.hypot(next.x, next.y) > NUDGE_M || solid({ x: p.x + next.x, y: p.y + next.y })) break;
    off.x = next.x; off.y = next.y;
  }
  return off;
}
