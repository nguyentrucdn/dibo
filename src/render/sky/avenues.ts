import type { Area, Road, Vec2 } from '../../map/types';
import type { Rect } from './cityMesh';
export { asWide, betweenHouses } from '../../map/fitStreets';

/** Wide roads in 3D. The map draws a big avenue as several one-way roads side by side; what lies between them is a green strip, not building land. */
/** Halves of one avenue are at most this far apart (m, middle to middle). */
const APART_M = 90, STEP = 8;

type Piece = { a: Vec2; b: Vec2; half: number; id: string };
/** Whether a spot is on a roadway, or within `pad` metres (up to 8) of one; `but`: leaving out one road. */
export function roadsAt(roads: Road[]): (p: Vec2, pad?: number, but?: string) => boolean {
  const CELL = 24, REACH = 8, cells = new Map<string, Piece[]>();
  for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], half = r.widthM / 2, m = half + REACH, c = { a, b, half, id: r.id };
    for (let x = Math.floor((Math.min(a.x, b.x) - m) / CELL); x <= Math.floor((Math.max(a.x, b.x) + m) / CELL); x++) for (let y = Math.floor((Math.min(a.y, b.y) - m) / CELL); y <= Math.floor((Math.max(a.y, b.y) + m) / CELL); y++) { const k = `${x},${y}`, l = cells.get(k); if (l) l.push(c); else cells.set(k, [c]); }
  }
  return (p, pad = 0, but) => (cells.get(`${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`) ?? []).some(({ a, b, half, id }) => {
    if (id === but) return false;
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < half + pad;
  });
}

/** The green strips between the halves of avenues: one-way roads of one name running alongside each other. Those in and just around `q`. */
export function mediansOf(roads: Road[], q: Rect): Area[] {
  const named = new Map<string, Road[]>(), out: Area[] = [], PAD = 24;
  for (const r of roads) if (r.oneway && r.name && !r.roundabout) { const l = named.get(r.name); if (l) l.push(r); else named.set(r.name, [r]); }
  for (const group of named.values()) if (group.length > 1) for (const r of group) {
    let near: Vec2[] = [], far: Vec2[] = [], n = 0;
    const end = () => { if (near.length > 1) out.push({ id: `median${r.id},${n++}`, kind: 'park', ring: [...near, ...far.reverse()] }); near = []; far = []; };
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 0.5) continue;
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, s = u.x > 0 || (u.x === 0 && u.y < 0) ? 1 : -1, v = { x: -u.y * s, y: u.x * s }, steps = Math.ceil(len / STEP);
      // (Looking one way only, so that each strip is found once.)
      for (let k = 0; k <= steps; k++) {
        const p = { x: a.x + (b.x - a.x) * (k / steps), y: a.y + (b.y - a.y) * (k / steps) }; if (p.x < q.x0 - PAD - APART_M || p.x > q.x1 + PAD + APART_M || p.y < q.y0 - PAD - APART_M || p.y > q.y1 + PAD + APART_M) { end(); continue; }
        let best = APART_M, half = 0;
        for (const o of group) for (let j = 0; j + 1 < o.pts.length; j++) {
          const c = o.pts[j], d = o.pts[j + 1], ex = d.x - c.x, ey = d.y - c.y, m = Math.hypot(ex, ey), cross = v.x * ey - v.y * ex; if (m < 0.5 || Math.abs(cross) < m * 0.94) continue;
          const t = ((c.x - p.x) * ey - (c.y - p.y) * ex) / cross, w = ((c.x - p.x) * v.y - (c.y - p.y) * v.x) / cross; if (w < 0 || w > 1 || t < 3 || t >= best) continue;
          best = t; half = o.widthM / 2;
        }
        const from = r.widthM / 2, to = best - half; if (!half || to - from < 1) { end(); continue; }
        near.push({ x: p.x + v.x * from, y: p.y + v.y * from }); far.push({ x: p.x + v.x * to, y: p.y + v.y * to });
      }
    }
    end();
  }
  return out;
}
export const isMedian = (a: Area) => a.id.startsWith('median');
