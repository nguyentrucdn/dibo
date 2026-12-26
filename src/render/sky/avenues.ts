import type { Area, Road, Vec2 } from '../../map/types';
import type { Rect } from './cityMesh';

/** Wide roads in 3D. The map draws a big avenue as several one-way roads side by side; what lies between them is a green strip, not building land. */
const LANE_M = 3.5, EDGE_M = 1, /** Halves of one avenue are at most this far apart (m, middle to middle). */ APART_M = 90, STEP = 8;

/** Roads as wide as their lanes. (Copies: the 2D games keep theirs.) */
export const asWide = (roads: Road[]): Road[] => roads.map(r => ({ ...r, widthM: Math.max(r.widthM, r.lanes ? r.lanes * LANE_M + EDGE_M : 0) }));

/** A street moves over at most this far to run between the houses; it's looked at every STEP_M; and it keeps this clear of them. */
const OVER_M = 3.6, STEP_M = 2, CLEAR_M = 0.25, LOOK_M = 8.5, LEAST = { alley: 2.2, minor: 3.2, major: 6 };
const spot = (p: Vec2) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
type Way = { road: Road; pts: Vec2[]; /** Across it. */ n: Vec2[]; /** From where to where there is no house, across it (null: it runs under one). */ gap: ([number, number] | null)[]; width: number; off: Vec2[]; held: boolean[] };
/**
 * Streets run between the real houses along them. The map's line is often a metre or two out, and it rarely says how wide
 * a street is: so where a house stands on one, it moves over into the gap, and narrows if that is too small. Where
 * streets meet they move together. Houses built right over a street don't count, nor do bridges. (Copies.)
 */
export function betweenHouses(roads: Road[], houses: Area[]): Road[] {
  const CELL = 16, cells = new Map<string, Vec2[][]>(), shared = new Map<string, number>();
  for (const { ring } of houses) { const xs = ring.map(p => p.x), ys = ring.map(p => p.y); for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++) for (let y = Math.floor(Math.min(...ys) / CELL); y <= Math.floor(Math.max(...ys) / CELL); y++) { const k = `${x},${y}`, l = cells.get(k); if (l) l.push(ring); else cells.set(k, [ring]); } }
  for (const r of roads) for (const k of new Set(r.pts.map(spot))) shared.set(k, (shared.get(k) ?? 0) + 1);
  /** The free stretch across a street at `p`, around its middle or (just inside a house) beside it. */
  const across = (p: Vec2, n: Vec2): [number, number] | null => {
    const near = new Set<Vec2[]>(), taken: [number, number][] = [];
    for (let x = Math.floor((p.x - Math.abs(n.x) * LOOK_M) / CELL); x <= Math.floor((p.x + Math.abs(n.x) * LOOK_M) / CELL); x++) for (let y = Math.floor((p.y - Math.abs(n.y) * LOOK_M) / CELL); y <= Math.floor((p.y + Math.abs(n.y) * LOOK_M) / CELL); y++) for (const r of cells.get(`${x},${y}`) ?? []) near.add(r);
    for (const ring of near) {
      const cut: number[] = [];
      for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], u = (a.x - p.x) * n.y - (a.y - p.y) * n.x, v = (b.x - p.x) * n.y - (b.y - p.y) * n.x; if (u > 0 !== v > 0) { const t = u / (u - v); cut.push((a.x + (b.x - a.x) * t - p.x) * n.x + (a.y + (b.y - a.y) * t - p.y) * n.y); } }
      cut.sort((a, b) => a - b); for (let i = 0; i + 1 < cut.length; i += 2) if (cut[i] < LOOK_M && cut[i + 1] > -LOOK_M) taken.push([cut[i], cut[i + 1]]);
    }
    taken.sort((a, b) => a[0] - b[0]); const free: [number, number][] = []; let from = -LOOK_M;
    for (const [a, b] of taken) { if (a > from + 1.2) free.push([from, a]); from = Math.max(from, b); } if (from < LOOK_M - 1.2) free.push([from, LOOK_M]);
    const away = ([a, b]: [number, number]) => Math.max(a, -b, 0), best = free.sort((a, b) => away(a) - away(b))[0]; return best && away(best) <= OVER_M - 1 ? best : null;
  };
  const ways = roads.map((road): Way | null => {
    if (road.bridge || road.roundabout) return null;
    const pts: Vec2[] = [], held: boolean[] = [];
    road.pts.forEach((a, i) => { pts.push(a); held.push(i === 0 || i === road.pts.length - 1 || (shared.get(spot(a)) ?? 0) > 1); const b = road.pts[i + 1]; if (!b) return; const k = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP_M); for (let j = 1; j < k; j++) { pts.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k }); held.push(false); } });
    const n = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], m = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: -(b.y - a.y) / m, y: (b.x - a.x) / m }; }), gap = pts.map((p, i) => across(p, n[i])), least = LEAST[road.cls];
    if (gap.every(g => !g || (g[0] <= -road.widthM / 2 && g[1] >= road.widthM / 2))) return null;
    const width = Math.min(road.widthM, Math.max(least, Math.min(...gap.map(g => (g ? Math.min(g[1] - g[0] - 2 * CLEAR_M, 2 * (OVER_M - g[0] - CLEAR_M), 2 * (OVER_M + g[1] - CLEAR_M)) : Infinity)))));
    return { road, pts, n, gap, width, off: pts.map(() => ({ x: 0, y: 0 })), held };
  });
  /** `m` across the street, brought to where it is clear of the houses. */
  const clear = (w: Way, i: number, m: number) => { const g = w.gap[i]; if (!g) return m; const a = g[0] + CLEAR_M + w.width / 2, b = g[1] - CLEAR_M - w.width / 2, to = a > b ? (a + b) / 2 : Math.max(a, Math.min(b, m)); return Math.max(-OVER_M, Math.min(OVER_M, to)); };
  // Where streets meet, the one that has to move farthest takes the others along. (A loose end stays.)
  const corner = new Map<string, Vec2>();
  for (const w of ways) if (w) w.pts.forEach((p, i) => { const k = spot(p); if (!w.held[i] || (shared.get(k) ?? 0) < 2) return; const m = clear(w, i, 0), had = corner.get(k); if (Math.abs(m) > (had ? Math.hypot(had.x, had.y) : 0.05)) corner.set(k, { x: w.n[i].x * m, y: w.n[i].y * m }); });
  return roads.map((road, q) => {
    const w = ways[q], moved = (p: Vec2) => { const c = corner.get(spot(p)); return c ? { x: p.x + c.x, y: p.y + c.y } : p; };
    // (One that needn't move itself: only its corners do.)
    if (!w) return road.pts.some(p => corner.has(spot(p))) ? { ...road, pts: road.pts.map(moved) } : road;
    const { pts, n, off, held } = w;
    pts.forEach((p, i) => { const c = held[i] ? corner.get(spot(p)) ?? { x: 0, y: 0 } : null, m = c ? 0 : clear(w, i, 0); off[i] = c ?? { x: n[i].x * m, y: n[i].y * m }; });
    // Eased along its length, never back into a house.
    for (let t = 0; t < 40; t++) for (let i = 1; i + 1 < pts.length; i++) if (!held[i]) {
      const x = (off[i - 1].x + off[i + 1].x) / 2, y = (off[i - 1].y + off[i + 1].y) / 2, m = x * n[i].x + y * n[i].y, to = clear(w, i, m); off[i] = { x: x + n[i].x * (to - m), y: y + n[i].y * (to - m) };
    }
    return { ...road, widthM: w.width, pts: simpler(pts.map((p, i) => (off[i].x || off[i].y ? { x: p.x + off[i].x, y: p.y + off[i].y } : p)), held) };
  });
}
/** Without the points that make next to no difference. */
function simpler(pts: Vec2[], keep: boolean[]): Vec2[] {
  const out = [pts[0]]; let from = 0;
  while (from < pts.length - 1) {
    let to = from + 1;
    for (let k = from + 2; k < pts.length && !keep[k - 1]; k++) { const a = pts[from], b = pts[k], m = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (pts.slice(from + 1, k).some(p => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / m > 0.08)) break; to = k; }
    out.push(pts[to]); from = to;
  }
  return out;
}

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
