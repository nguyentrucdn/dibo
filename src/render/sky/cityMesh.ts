import type { Area, MapData, MapTree, Poi, Vec2 } from '../../map/types';
import { housesOf } from '../../map/fitHouses';
import type { Street } from './houses';

/** How the 3D city is laid out: the squares it is split into, and what stands and drives along the streets. */
/** The preload is split into squares of about this size. */
export const SQUARE_M = 250;

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Square = { key: string; rect: Rect; buildings: Area[]; areas: Area[]; roads: MapData['roads']; /** Real ones. */ trees?: MapTree[]; /** Shops, cafés, hotels in it, or just outside. */ places?: Poi[] };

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

/** `rect` of the map in squares. (Houses from the air count as buildings here, and nowhere else.) Each building belongs to one square; streets, water and parks to all they touch. */
export function squaresOf(map: Pick<MapData, 'areas' | 'roads' | 'trees' | 'houses'> & { pois?: Poi[] }, rect: Rect, prefix = ''): Square[] {
  const nx = Math.max(1, Math.round((rect.x1 - rect.x0) / SQUARE_M)), ny = Math.max(1, Math.round((rect.y1 - rect.y0) / SQUARE_M)), w = (rect.x1 - rect.x0) / nx, h = (rect.y1 - rect.y0) / ny;
  const out: Square[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    out.push({ key: `${prefix}${i},${j}`, rect: { x0: rect.x0 + i * w, y0: rect.y0 + j * h, x1: rect.x0 + (i + 1) * w, y1: rect.y0 + (j + 1) * h }, buildings: [], areas: [], roads: [] });
  const cell = (v: number, from: number, size: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v - from) / size)));
  for (const a of [...map.areas, ...housesOf(map, prefix)]) {
    const b = bbox(a.ring);
    if (a.kind === 'building') { out[cell((b.y0 + b.y1) / 2, rect.y0, h, ny) * nx + cell((b.x0 + b.x1) / 2, rect.x0, w, nx)].buildings.push(a); continue; }
    for (const s of out) if (hits(b, s.rect)) s.areas.push(a);
  }
  for (const r of map.roads) { const b = bbox(r.pts, r.widthM + 4); for (const s of out) if (hits(b, s.rect)) s.roads.push(r); }
  for (const p of map.pois ?? []) if (p.kind !== 'landmark') for (const s of out) if (p.pos.x >= s.rect.x0 - 20 && p.pos.x < s.rect.x1 + 20 && p.pos.y >= s.rect.y0 - 20 && p.pos.y < s.rect.y1 + 20) (s.places ??= []).push(p);
  for (const t of map.trees ?? []) if (t.x >= rect.x0 && t.x < rect.x1 && t.y >= rect.y0 && t.y < rect.y1) (out[cell(t.y, rect.y0, h, ny) * nx + cell(t.x, rect.x0, w, nx)].trees ??= []).push(t);
  return out;
}
