import type { Area, MapData, Vec2 } from '../../map/types';
import type { CityStyle, RoofKind } from './cityStyle';

/**
 * The 3D city's shapes, as plain numbers (no 3D library here): how tall each building is, its walls and roof, and the
 * squares the city is split into. Metres; x east, y up, z south (the map's y).
 */
/** You fly at this height (m); no building comes near it, since the rules let you pass over everything. */
export const FLY_M = 30;
export const TALLEST_M = 19;
/** The preload is split into squares of about this size. */
export const SQUARE_M = 250;

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Square = { key: string; rect: Rect; buildings: Area[]; areas: Area[]; roads: MapData['roads'] };
export type Mesh = { pos: number[]; normal: number[]; color: number[]; uv: number[]; index: number[] };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
/** Twice the ring's signed area: positive when it runs clockwise on screen. */
const area2 = (r: Vec2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0);

/** The map has no heights, so they are guessed: as many floors as houses there have, more on a big footprint; always the same for one building. */
export function heightOf(a: Area, st: CityStyle): number {
  const m2 = Math.abs(area2(a.ring)) / 2, [lo, hi] = st.floors;
  if (m2 < 14) return 3.2;
  const floors = lo + Math.floor(hash(a.id) * (hi - lo + 1)) + (m2 > 350 ? 1 : 0);
  return Math.min(TALLEST_M, SHOP_M + floors * FLOOR_M + hash(`${a.id}h`) * 1.2);
}

const rgb = (hex: string, k: number): RGB => [1, 3, 5].map(i => Math.min(1, (parseInt(hex.slice(i, i + 2), 16) / 255) * k)) as RGB;
/** One window is this wide, one floor this high; a wall picture holds GRID × GRID of them. */
const WINDOW_M = 3.4, FLOOR_M = 3.2;
export const GRID = 4, STYLES = 3;
/** The ground floor: shops. */
const SHOP_M = 3.4;
/** Up to this size a house gets the roof its place is known for; bigger or crooked ones are flat. */
const PEAK_MAX_M2 = 420, PEAK_M = 5;

const inside = (p: Vec2, r: Vec2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i].y > p.y !== r[j].y > p.y && p.x < ((r[j].x - r[i].x) * (p.y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
const mesh = (): Mesh => ({ pos: [], normal: [], color: [], uv: [], index: [] });
type RGB = [number, number, number];
const times = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

/** An upright piece of wall from p to q, y0 up to y1 (at q: `y2`), darker at its foot. `uv`: from (u0, v0), u wide and v high. */
function wallPiece(m: Mesh, p: Vec2, q: Vec2, y0: number, y1: number, low: RGB, high: RGB, uv: [number, number, number, number], y2 = y1) {
  const n = m.pos.length / 3, len = Math.hypot(q.x - p.x, q.y - p.y), nx = (q.y - p.y) / len, nz = -(q.x - p.x) / len;
  m.pos.push(p.x, y0, p.y, q.x, y0, q.y, q.x, y2, q.y, p.x, y1, p.y);
  for (let k = 0; k < 4; k++) { m.normal.push(nx, 0, nz); m.color.push(...(k < 2 ? low : high)); }
  m.uv.push(uv[0], uv[1], uv[0] + uv[2], uv[1], uv[0] + uv[2], uv[1] + (uv[3] * (y2 - y0)) / (y1 - y0 || 1), uv[0], uv[1] + uv[3]);
  m.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
}
/** A box standing on a roof. */
function boxOn(m: Mesh, at: Vec2, y: number, w: number, h: number, c: RGB) {
  const r = w / 2, ring = [{ x: at.x - r, y: at.y - r }, { x: at.x + r, y: at.y - r }, { x: at.x + r, y: at.y + r }, { x: at.x - r, y: at.y + r }];
  ring.forEach((p, i) => wallPiece(m, p, ring[(i + 1) % 4], y, y + h, times(c, 0.8), c, [0, 0, 0, 0]));
  const n = m.pos.length / 3;
  for (const p of ring) { m.pos.push(p.x, y + h, p.y); m.normal.push(0, 1, 0); m.color.push(...times(c, 1.1)); m.uv.push(0, 0); }
  m.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
}

/** A sloping piece of roof (points in order, `up`: how it leans), with tiles running down it. */
function slope(m: Mesh, pts: [number, number, number][], normal: RGB, c: RGB, along: Vec2) {
  const n = m.pos.length / 3;
  pts.forEach(p => { m.pos.push(...p); m.normal.push(...normal); m.color.push(...c); const u = p[0] * along.x + p[2] * along.y, v = -p[0] * along.y + p[2] * along.x; m.uv.push(u / 2.4 + 0.5, (v * (normal[1] > 0.1 ? 1 / normal[1] : 1)) / 2.4); });
  for (let k = 1; k + 1 < pts.length; k++) {
    const [A, B, C] = [pts[0], pts[k], pts[k + 1]], ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    m.index.push(n, n + (ny > 0 ? k : k + 1), n + (ny > 0 ? k + 1 : k));
  }
}
const pickKind = (kinds: CityStyle['kinds'], r: number): RoofKind => { let x = r * kinds.reduce((s, [, w]) => s + w, 0); for (const [k, w] of kinds) if ((x -= w) < 0) return k; return kinds[0][0]; };
const pickOf = <T>(list: readonly T[], r: number) => list[Math.floor(r * list.length) % list.length];

export type CityMeshes = { /** By kind of front. */ walls: Mesh[]; shops: Mesh; roofs: Mesh };
/** Many buildings in a few meshes, the way they look in `st`: walls, shops along the ground floor, and roofs. `triangulate`: a ring's triangles, as corner numbers. */
export function buildingMeshes(list: Area[], triangulate: (ring: Vec2[]) => number[][], st: CityStyle): CityMeshes {
  const walls = Array.from({ length: STYLES }, mesh), shops = mesh(), roofs = mesh();
  for (const a of list) {
    // Always the same way round, so that every wall faces out.
    const ring = area2(a.ring) > 0 ? a.ring : [...a.ring].reverse();
    if (ring.length < 3) continue;
    const m2 = area2(ring) / 2, h = heightOf(a, st), base = hash(`${a.id}w`), wall = rgb(pickOf(st.walls, base), 0.97 + hash(`${a.id}v`) * 0.12), shop = h > SHOP_M + 2, y0 = shop ? SHOP_M : 0, floors = Math.max(1, Math.round((h - y0) / FLOOR_M));
    const tiles = rgb(pickOf(st.roofs, hash(`${a.id}t`)), 0.94 + base * 0.12);
    // Where in the picture it starts, so that not every house has its lights on in the same rooms.
    const du = Math.floor(base * 97) % GRID, dv = Math.floor(base * 389) % GRID, front = walls[Math.floor(hash(`${a.id}s`) * STYLES)];
    const mid = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length };
    const convex = ring.every((p, i) => { const q = ring[(i + 1) % ring.length], r = ring[(i + 2) % ring.length]; return (q.x - p.x) * (r.y - q.y) - (r.x - q.x) * (q.y - p.y) > -0.5; });
    const kind: RoofKind = convex && ring.length <= 9 && m2 >= 14 && m2 < PEAK_MAX_M2 ? pickKind(st.kinds, hash(`${a.id}r`)) : 'flat';
    const put = (p: Vec2, q: Vec2, i: number, yp = h, yq = h) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 0.05) return;
      const u = Math.max(1, Math.round(len / WINDOW_M)) / GRID;
      if (shop) wallPiece(shops, p, q, 0, SHOP_M, times(wall, 0.72), times(wall, 0.95), [(du + i) / GRID, 0, u, 1]);
      wallPiece(front, p, q, y0, yp, times(wall, shop ? 0.88 : 0.7), times(wall, 1.05), [(du + i) / GRID, dv / GRID, u, (floors / GRID) * ((yp - y0) / (h - y0))], yq);
    };
    if (kind === 'gable' || kind === 'stepped') {
      // A ridge along the longest side: the walls under its ends rise to a point.
      const L = ring.map((p, i) => ({ p, q: ring[(i + 1) % ring.length] })).reduce((b, e) => (Math.hypot(e.q.x - e.p.x, e.q.y - e.p.y) > Math.hypot(b.q.x - b.p.x, b.q.y - b.p.y) ? e : b)), len = Math.hypot(L.q.x - L.p.x, L.q.y - L.p.y);
      const u = { x: (L.q.x - L.p.x) / len, y: (L.q.y - L.p.y) / len }, off = (p: Vec2) => -p.x * u.y + p.y * u.x, all = ring.map(off), lo = Math.min(...all), hi = Math.max(...all), c = (lo + hi) / 2, half = (hi - lo) / 2;
      const rise = Math.min(PEAK_M, half * st.pitch), d = (p: Vec2) => off(p) - c, y = (p: Vec2) => h + rise * (1 - Math.min(1, Math.abs(d(p)) / half));
      const pts: Vec2[] = [], ends: [Vec2, Vec2, Vec2][] = [];
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length], a0 = d(p), b0 = d(q); pts.push(p);
        if (a0 * b0 < 0 && Math.min(Math.abs(a0), Math.abs(b0)) > 0.05) { const t = a0 / (a0 - b0), r = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; pts.push(r); ends.push([p, r, q]); }
      });
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; put(p, q, i, y(p), y(q)); });
      for (const s of [1, -1]) {
        const side = pts.filter(p => d(p) * s >= -1e-6), k = Math.hypot(rise, half);
        if (side.length >= 3) slope(roofs, side.map(p => [p.x, y(p) + 0.05, p.y]), [(-u.y * s * rise) / k, half / k, (u.x * s * rise) / k], times(tiles, s > 0 ? 1 : 0.92), u);
      }
      if (kind === 'stepped') for (const [p, r, q] of ends) {
        // The stairs of a canal house's front, standing proud of the roof, with white caps.
        const w = Math.hypot(q.x - p.x, q.y - p.y), n = { x: (q.y - p.y) / w, y: -(q.x - p.x) / w }, at = (m: number, o: number) => { const t = m, A = t < 0 ? p : q, z = Math.abs(t); return { x: r.x + (A.x - r.x) * z + n.x * o, y: r.y + (A.y - r.y) * z + n.y * o }; };
        const N = 4;
        for (let i = 0; i < N; i++) {
          const z = 1 - i / N, bottom = h + (rise * i) / N - 0.4, top = h + (rise * (i + 1)) / N + 0.55;
          wallPiece(roofs, at(-z, 0.12), at(z, 0.12), bottom, top, times(wall, 0.95), times(wall, 1.05), [0, 0, 0, 0]); wallPiece(roofs, at(z, -0.25), at(-z, -0.25), bottom, top, wall, wall, [0, 0, 0, 0]);
          wallPiece(roofs, at(-z, 0.2), at(z, 0.2), top - 0.25, top, [0.93, 0.9, 0.84], [0.95, 0.92, 0.86], [0, 0, 0, 0]);
        }
      }
      if (st.chimney && base > 0.35 && half > 1.6) { const e = ends[0]?.[1] ?? mid; boxOn(roofs, { x: e.x + (mid.x - e.x) * 0.45, y: e.y + (mid.y - e.y) * 0.45 }, h + rise * 0.6, 1, rise * 0.4 + 1.3, rgb(st.chimney, 1)); }
      continue;
    }
    ring.forEach((p, i) => put(p, ring[(i + 1) % ring.length], i));
    if (kind === 'hip' || kind === 'mansard') {
      // One slope up from each wall: to a point, or (a mansard) steeply to a smaller roof with a flat top.
      const span = Math.sqrt(m2), k = kind === 'hip' ? 0 : 1 - Math.min(0.3, 2.4 / span), top = h + (kind === 'hip' ? Math.min(PEAK_M, span * 0.5 * st.pitch) : 2.7), up = ring.map(p => ({ x: mid.x + (p.x - mid.x) * k, y: mid.y + (p.y - mid.y) * k }));
      ring.forEach((p, i) => {
        const j = (i + 1) % ring.length, q = ring[j], len = Math.hypot(q.x - p.x, q.y - p.y);
        if (len < 0.05) return;
        const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len }, out = Math.abs(u.x * (up[i].y - p.y) - u.y * (up[i].x - p.x)), l = Math.hypot(out, top - h) || 1;
        const face: [number, number, number][] = [[p.x, h, p.y], [q.x, h, q.y], [up[j].x, top, up[j].y]]; if (k) face.push([up[i].x, top, up[i].y]);
        slope(roofs, face, [(u.y * (top - h)) / l, out / l, (-u.x * (top - h)) / l], times(tiles, 0.92 + (i % 2) * 0.1), u);
        // Dormer windows in the mansard.
        if (k && len > 4) for (let m = 1.8; m < len - 1.4; m += 3.4) boxOn(roofs, { x: p.x + u.x * m - u.y * 0.75, y: p.y + u.y * m + u.x * 0.75 }, h + 0.3, 1.2, 1.6, [0.86, 0.85, 0.8]);
      });
      if (k) slope(roofs, up.map(p => [p.x, top, p.y]), [0, 1, 0], times(tiles, 1.1), { x: 1, y: 0 });
      if (st.chimney && base > 0.4 && m2 > 40) boxOn(roofs, { x: mid.x + (ring[0].x - mid.x) * 0.45, y: mid.y + (ring[0].y - mid.y) * 0.45 }, h + (kind === 'hip' ? 0.2 : 2.6), 1.1, kind === 'hip' ? (top - h) * 0.7 + 1.4 : 1.6, rgb(st.chimney, 1));
      continue;
    }
    // Flat: in the tiles' colour where roofs are never flat (a house too big or crooked for a slope here), otherwise a pale terrace.
    const terrace = st.kinds.some(([x]) => x === 'flat'), roof = terrace ? times(rgb('#cfc8bb', 1), 0.8 + base * 0.25) : times(tiles, 0.95), n = roofs.pos.length / 3;
    for (const p of ring) { roofs.pos.push(p.x, h, p.y); roofs.normal.push(0, 1, 0); roofs.color.push(...roof); if (terrace) roofs.uv.push(0, 0); else roofs.uv.push(p.x / 2.4, p.y / 2.4); }
    for (const [i, j, k] of triangulate(ring)) {
      const A = ring[i], B = ring[j], C = ring[k], up = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y) < 0;
      roofs.index.push(n + i, n + (up ? j : k), n + (up ? k : j));
    }
    if (terrace && m2 > 24 && inside(mid, ring)) {
      if (st.top === 'tank') { if (base < 0.75) boxOn(roofs, mid, h, 1.5, 1.7, base < 0.5 ? [0.78, 0.83, 0.87] : [0.33, 0.52, 0.72]); }
      else if (st.top === 'solar') boxOn(roofs, mid, h, 1.9, 0.8, [0.2, 0.3, 0.5]);
      else if (st.top === 'barrel') { if (m2 > 90 && base < 0.5) { boxOn(roofs, mid, h, 1.1, 1.8, [0.3, 0.25, 0.22]); boxOn(roofs, mid, h + 1.8, 2.6, 2.7, [0.5, 0.36, 0.26]); } }
      const by = { x: mid.x + 3.4, y: mid.y + 1.2 };
      if (m2 > 90 && inside(by, ring)) boxOn(roofs, by, h, 2.3, 2, times(wall, 0.92));
    }
  }
  return { walls, shops, roofs };
}

/** Many places have few houses on the map: under this share of the land built on (water and parks aside), the gaps along the streets are filled. */
const SPARSE = 0.2;
export function isSparse(map: Pick<MapData, 'areas' | 'bounds'>): boolean {
  const all = map.bounds.w * map.bounds.h; let built = 0, open = 0;
  for (const a of map.areas) { const m2 = Math.abs(area2(a.ring)) / 2; if (a.kind === 'building') built += m2; else open += m2; }
  return built < SPARSE * (all - Math.min(open, all * 0.6));
}
/** Made-up houses along streets, front to the street, wherever `free` says there is nothing. `taken`: the middles of those already there (added to). They are only for show. */
export function fillLots(roads: MapData['roads'], free: (p: Vec2) => boolean, taken: Vec2[]): Area[] {
  const out: Area[] = [];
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
        if (hash(`${id}g`) > 0.11 && [mid, ...ring, at(m, near + deep / 2), at(m + w, near + deep / 2)].every(free) && !taken.some(t => Math.hypot(t.x - mid.x, t.y - mid.y) < (Math.hypot(w, deep) + 9) / 2 * (Math.abs((t.x - mid.x) * u.y - (t.y - mid.y) * u.x) < 2.5 ? 0.5 : 1))) { taken.push(mid); out.push({ id, kind: 'building', ring }); }
        m += w + (hash(`${id}w`) < 0.25 ? 2 : 0.15);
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
