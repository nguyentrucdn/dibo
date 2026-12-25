import type { Area, MapData, Vec2 } from '../../map/types';
import { area2, hash, type Street } from './houses';

/** How the 3D city is laid out: the squares it is split into, made-up houses where the map has none, and what stands and drives along the streets. */
/** The preload is split into squares of about this size. */
export const SQUARE_M = 250;

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Square = { key: string; rect: Rect; buildings: Area[]; areas: Area[]; roads: MapData['roads'] };

/** Which walls look onto these streets. */
export function facing(roads: MapData['roads']): Street {
  const CELL = 24, REACH = 9, cells = new Map<string, [Vec2, Vec2, number][]>();
  for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], pad = r.widthM / 2 + REACH;
    for (let x = Math.floor((Math.min(a.x, b.x) - pad) / CELL); x <= Math.floor((Math.max(a.x, b.x) + pad) / CELL); x++) for (let y = Math.floor((Math.min(a.y, b.y) - pad) / CELL); y <= Math.floor((Math.max(a.y, b.y) + pad) / CELL); y++) { const k = `${x},${y}`, l = cells.get(k); if (l) l.push([a, b, pad]); else cells.set(k, [[a, b, pad]]); }
  }
  return (m, n) => (cells.get(`${Math.floor(m.x / CELL)},${Math.floor(m.y / CELL)}`) ?? []).some(([a, b, pad]) => {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.y - a.y) * dy) / (dx * dx + dy * dy || 1))), x = a.x + dx * t - m.x, y = a.y + dy * t - m.y, d = Math.hypot(x, y);
    return d < pad && (x * n.x + y * n.y) > d * 0.75;
  });
}

/** Many places have few houses on the map: under this share of the land built on (water and parks aside), the gaps along the streets are filled. */
const SPARSE = 0.2, /** In a crowded city more of it is, and the big buildings alone come to over a quarter. */ CROWDED = 0.4;
export function isSparse(map: Pick<MapData, 'areas' | 'bounds'>, share = SPARSE): boolean {
  const all = map.bounds.w * map.bounds.h; let built = 0, open = 0;
  for (const a of map.areas) { const m2 = Math.abs(area2(a.ring)) / 2; if (a.kind === 'building') built += m2; else open += m2; }
  return built < share * (all - Math.min(open, all * 0.6));
}
/** Whether to fill in houses. In some countries (`patchy`) a map can hold every big building and hardly a house, so more is asked of it. */
export const needsHouses = (map: Pick<MapData, 'areas' | 'bounds'>, style: { patchy?: true }) => isSparse(map, style.patchy ? CROWDED : SPARSE);
/** Whether a square is in a town: this many metres of street in one of the usual size (a lone road is 250, a town 900 and more). */
const TOWN_M = 600;
export function inTown({ rect: q, roads }: Pick<Square, 'rect' | 'roads'>): boolean {
  let m = 0;
  for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(len / 12);
    for (let k = 0; k < n; k++) { const x = a.x + ((b.x - a.x) * (k + 0.5)) / n, y = a.y + ((b.y - a.y) * (k + 0.5)) / n; if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) m += len / n; }
  }
  return m / ((q.x1 - q.x0) * (q.y1 - q.y0)) > TOWN_M / SQUARE_M ** 2;
}
/** The islands inside roundabouts, as circles [x, y, radius]. (One can come as a ring or as several arcs: three points of any give the whole circle.) */
function islands(roads: MapData['roads']): [number, number, number][] {
  return roads.flatMap(({ roundabout, pts }): [number, number, number][] => {
    const n = pts.length - 1; if (!roundabout || n < 2) return [];
    const ring = Math.hypot(pts[0].x - pts[n].x, pts[0].y - pts[n].y) < 1, o = pts[0], p = pts[Math.round(ring ? n / 3 : n / 2)], q = pts[ring ? Math.round((n * 2) / 3) : n];
    const bx = p.x - o.x, by = p.y - o.y, cx = q.x - o.x, cy = q.y - o.y, d = 2 * (bx * cy - by * cx), b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    const x = (cy * b2 - by * c2) / d, y = (bx * c2 - cx * b2) / d, r = Math.hypot(x, y); return r < 90 ? [[o.x + x, o.y + y, r]] : [];
  });
}
/** Winding lanes across a square, for an old town whose own are footpaths (which the map leaves out). Only houses are built along them; nothing drives there. */
export function lanesOf(q: Rect): MapData['roads'] {
  const out: MapData['roads'] = [], EVERY = 21;
  for (let y = Math.ceil(q.y0 / EVERY) * EVERY; y < q.y1; y += EVERY) {
    const pts: Vec2[] = []; for (let x = Math.floor(q.x0 / 40) * 40; x <= q.x1 + 40; x += 40) pts.push({ x, y: y + Math.sin(x / 47 + y / 300) * 9 + Math.sin(x / 19) * 2 });
    out.push({ id: `lane${y}`, cls: 'alley', pts, widthM: 1.5, roundabout: false });
  }
  return out;
}
/** Made-up houses along streets, front to the street, wherever `bare` says there is nothing. `taken`: the middles of those already there (added to). They are only for show. `packed`: how many more rows stand behind, as in a crowded town. */
export function fillLots(roads: MapData['roads'], bare: (p: Vec2) => boolean, taken: Vec2[], packed = 0, /** Whether a house may stand on this plot. */ fits: (ring: Vec2[]) => boolean = () => true): Area[] {
  const out: Area[] = [], round = islands(roads), free = (p: Vec2) => round.every(([x, y, r]) => Math.hypot(p.x - x, p.y - y) > r) && bare(p);
  for (const r of roads) {
    if (r.cls === 'alley') continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / (len || 1), y: (b.y - a.y) / (len || 1) };
      for (const s of [1, -1]) for (let m = 1.5, k = 0; ; k++) {
        const id = `lot${Math.round(a.x * 10)},${Math.round(a.y * 10)},${s},${k}`, w = 4.6 + hash(id) * 3.4, deep = 9 + hash(`${id}d`) * 6, near = r.widthM / 2 + 2.6 + hash(`${id}n`) * 0.8;
        if (m + w > len) break;
        const at = (x: number, y: number) => ({ x: a.x + u.x * x - u.y * y * s, y: a.y + u.y * x + u.x * y * s }), mid = at(m + w / 2, near + deep / 2);
        const ring = [at(m, near), at(m + w, near), at(m + w, near + deep), at(m, near + deep)];
        // One in nine stays a garden.
        if (hash(`${id}g`) > 0.11 && [mid, ...ring, at(m, near + deep / 2), at(m + w, near + deep / 2)].every(free) && !taken.some(t => Math.hypot(t.x - mid.x, t.y - mid.y) < (Math.hypot(w, deep) + 9) / 2 * (Math.abs((t.x - mid.x) * u.y - (t.y - mid.y) * u.x) < 2.5 ? 0.5 : 1))) if (fits(ring)) { taken.push(mid); out.push({ id, kind: 'building', ring }); }
        m += w + (hash(`${id}w`) < 0.25 ? 2 : 0.15);
      }
    }
  }
  return packed ? fillBehind(roads, free, out, packed, fits) : out;
}
/** Whether two four-cornered houses stand clear of each other: some wall of one has the other wholly on its far side. */
const apart = (a: Vec2[], b: Vec2[]) => [[a, b], [b, a]].some(([r, o]) => r.some((p, i) => { const q = r[(i + 1) % 4], n = { x: q.y - p.y, y: p.x - q.x }, k = Math.sign((r[(i + 2) % 4].x - p.x) * n.x + (r[(i + 2) % 4].y - p.y) * n.y); return o.every(v => ((v.x - p.x) * n.x + (v.y - p.y) * n.y) * k < 0); }));
/** Smaller houses in rows behind those along the streets, and along the alleys, a little askew. */
function fillBehind(roads: MapData['roads'], free: (p: Vec2) => boolean, front: Area[], rows: number, fits: (ring: Vec2[]) => boolean): Area[] {
  const CELL = 20, cells = new Map<string, Vec2[][]>(), out = [...front], key = (p: Vec2, i = 0, j = 0) => `${Math.floor(p.x / CELL) + i},${Math.floor(p.y / CELL) + j}`, midOf = (r: Vec2[]) => ({ x: (r[0].x + r[2].x) / 2, y: (r[0].y + r[2].y) / 2 });
  const keep = (r: Vec2[]) => { const k = key(midOf(r)), l = cells.get(k); if (l) l.push(r); else cells.set(k, [r]); };
  for (const a of front) keep(a.ring);
  for (let row = 0; row <= rows; row++) for (const r of roads) {
    if (row === 0 && r.cls !== 'alley') continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 6) continue;
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      for (const s of [1, -1]) for (let m = 0.5, k = 0; ; k++) {
        const id = `back${Math.round(a.x * 10)},${Math.round(a.y * 10)},${s},${row},${k}`, w = 5 + hash(id) * 4, deep = 7 + hash(`${id}d`) * 4.5; if (m + w > len) break;
        const near = r.widthM / 2 + 1.6 + (row ? 15 + (row - 1) * 13 : 0) + hash(`${id}n`) * 2, t = (hash(`${id}t`) - 0.5) * 0.24, c = Math.cos(t), z = Math.sin(t), mid = { x: m + w / 2, y: near + deep / 2 };
        const at = (x: number, y: number) => { const X = mid.x + (x * c - y * z), Y = mid.y + (x * z + y * c); return { x: a.x + u.x * X - u.y * Y * s, y: a.y + u.y * X + u.x * Y * s }; };
        const W = w / 2, D = deep / 2, ring = [at(-W, -D), at(W, -D), at(W, D), at(-W, D)], wide = [at(-W - 0.6, -D - 0.6), at(W + 0.6, -D - 0.6), at(W + 0.6, D + 0.6), at(-W - 0.6, D + 0.6)];
        // One in six leaves room for a garden and its trees.
        if (hash(`${id}g`) > 0.16 && [-1, 0, 1].every(x => [-1, 0, 1].every(y => (cells.get(key(at(0, 0), x, y)) ?? []).every(o => apart(wide, o)))) && [at(0, 0), ...wide, at(-W, 0), at(W, 0), at(0, -D), at(0, D)].every(free) && fits(ring)) { keep(ring); out.push({ id, kind: 'building', ring }); }
        m += w + 1 + hash(`${id}w`) * 1.6;
      }
    }
  }
  return out;
}

/** Points along a street every `every` metres, `off` metres to alternating sides: for street trees and lamps. */
export function alongStreet(pts: Vec2[], every: number, off: number): Vec2[] {
  const out: Vec2[] = []; let left = every / 2, side = 1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.01) continue;
    const d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }; let m = left;
    for (; m <= len; m += every) { out.push({ x: a.x + d.x * m - d.y * off * side, y: a.y + d.y * m + d.x * off * side }); side = -side; }
    left = m - len;
  }
  return out;
}

/** Where something that has driven `m` metres along a street is, and which way it faces; it turns round at the end. */
export function driveAlong(pts: Vec2[], total: number, m: number, lane: number): { x: number; y: number; dir: number } {
  const k = ((m % (2 * total)) + 2 * total) % (2 * total), back = k > total; let left = back ? 2 * total - k : k;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left > len && i + 2 < pts.length) { left -= len; continue; }
    const t = len ? Math.min(1, left / len) : 0, dir = Math.atan2(b.y - a.y, b.x - a.x) + (back ? Math.PI : 0);
    return { x: a.x + (b.x - a.x) * t - Math.sin(dir) * lane, y: a.y + (b.y - a.y) * t + Math.cos(dir) * lane, dir };
  }
  return { ...pts[0], dir: 0 };
}

const bbox = (pts: Vec2[], pad = 0): Rect => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
};
const hits = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** `rect` of the map in squares. Each building belongs to one square; streets, water and parks to all they touch. */
export function squaresOf(map: Pick<MapData, 'areas' | 'roads'>, rect: Rect, prefix = ''): Square[] {
  const nx = Math.max(1, Math.round((rect.x1 - rect.x0) / SQUARE_M)), ny = Math.max(1, Math.round((rect.y1 - rect.y0) / SQUARE_M)), w = (rect.x1 - rect.x0) / nx, h = (rect.y1 - rect.y0) / ny;
  const out: Square[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    out.push({ key: `${prefix}${i},${j}`, rect: { x0: rect.x0 + i * w, y0: rect.y0 + j * h, x1: rect.x0 + (i + 1) * w, y1: rect.y0 + (j + 1) * h }, buildings: [], areas: [], roads: [] });
  const cell = (v: number, from: number, size: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v - from) / size)));
  for (const a of map.areas) {
    const b = bbox(a.ring);
    if (a.kind === 'building') { out[cell((b.y0 + b.y1) / 2, rect.y0, h, ny) * nx + cell((b.x0 + b.x1) / 2, rect.x0, w, nx)].buildings.push(a); continue; }
    for (const s of out) if (hits(b, s.rect)) s.areas.push(a);
  }
  for (const r of map.roads) { const b = bbox(r.pts, r.widthM + 4); for (const s of out) if (hits(b, s.rect)) s.roads.push(r); }
  return out;
}
