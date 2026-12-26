import type { Area, MapData, Vec2 } from './types';

const LANE_M = 3.5, CELL = 30, LEAST_M2 = 14;
const area = (r: Vec2[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
const inside = (p: Vec2, r: Vec2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i].y > p.y !== r[j].y > p.y && p.x < ((r[j].x - r[i].x) * (p.y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
const off = (p: Vec2, a: Vec2, b: Vec2) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y); };
/** Points along a ring and a few within it. */
const samples = (r: Vec2[]) => { const mid = { x: r.reduce((s, p) => s + p.x, 0) / r.length, y: r.reduce((s, p) => s + p.y, 0) / r.length }, edge = r.flatMap((p, i) => { const q = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2)); return Array.from({ length: n }, (_, k) => ({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n })); }); return { mid, edge, within: [mid, ...[0.35, 0.7].flatMap(t => edge.map(p => ({ x: mid.x + (p.x - mid.x) * t, y: mid.y + (p.y - mid.y) * t })))].filter(p => inside(p, r)) }; };
class Grid<T> {
  private cells = new Map<string, T[]>();
  add(pts: Vec2[], pad: number, v: T) { const xs = pts.map(p => p.x), ys = pts.map(p => p.y); for (let x = Math.floor((Math.min(...xs) - pad) / CELL); x <= Math.floor((Math.max(...xs) + pad) / CELL); x++) for (let y = Math.floor((Math.min(...ys) - pad) / CELL); y <= Math.floor((Math.max(...ys) + pad) / CELL); y++) { const k = `${x},${y}`, l = this.cells.get(k); if (l) l.push(v); else this.cells.set(k, [v]); } }
  at(p: Vec2): T[] { return this.cells.get(`${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`) ?? []; }
}

/**
 * House outlines seen from the air, fitted to a map: without those it has already, and those that stand in the water, on
 * another or in a road (small streets are later drawn as narrow as their houses leave them). Each as x, y, x, y, …
 */
export function fitHouses(map: Pick<MapData, 'roads' | 'areas'>, rings: Vec2[][]): number[][] {
  const roads = new Grid<{ a: Vec2; b: Vec2; free: number }>(), taken = new Grid<Vec2[]>(), out: number[][] = [];
  for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], free = r.cls === 'major' ? Math.max(r.widthM, (r.lanes ?? 0) * LANE_M + 1) / 2 : r.cls === 'minor' ? 3.1 : 1.8; roads.add([a, b], free + 1, { a, b, free }); }
  for (const x of map.areas) if (x.kind !== 'park') taken.add(x.ring, 0, x.ring);
  for (const raw of rings) {
    const ring = raw.map(p => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })).filter((p, i, l) => { const q = l[(i + 1) % l.length]; return p.x !== q.x || p.y !== q.y; });
    if (ring.length < 3 || area(ring) < LEAST_M2) continue;
    const { edge, within } = samples(ring);
    if ([...edge, ...within].some(p => roads.at(p).some(s => off(p, s.a, s.b) < s.free))) continue;
    // (Neighbours may touch, or lap over a little.)
    if (within.filter(p => taken.at(p).some(o => inside(p, o))).length > within.length * 0.12) continue;
    taken.add(ring, 0, ring); out.push(ring.flatMap(p => [p.x, p.y]));
  }
  return out;
}
/** Those houses as buildings; `prefix` tells one square's from another's. */
export const housesOf = (map: Pick<MapData, 'houses'>, prefix = ''): Area[] => (map.houses ?? []).map((h, i) => ({ id: `${prefix}ov${i}`, kind: 'building', ring: Array.from({ length: h.length / 2 }, (_, k) => ({ x: h[k * 2], y: h[k * 2 + 1] })) }));

/** The map to play on: those houses are buildings like any other, so they stand in your way, stop shots, and are on the flat map too. (Sent and kept, they are plain rows of numbers.) */
export function solidHouses(map: MapData): MapData {
  if (!map.houses?.length) return map;
  const { houses: _rows, ...rest } = map;
  return { ...rest, areas: [...map.areas, ...housesOf(map)], overture: true };
}
