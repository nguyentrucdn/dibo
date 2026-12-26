import type { Area, MapData, Road, Vec2 } from './types';

export type Surface = 'road' | 'offroad' | 'building' | 'water';
type Seg = { a: Vec2; b: Vec2; half: number; roadId: string };
type Cell = { segs: Seg[]; areas: Area[] };

/** How far past its bounds the map is drawn; beyond that there's nothing, so it's the edge you drive up against. */
export const MAP_MARGIN_M = 60;

/** Inside the drawn map? */
export const onMap = (map: MapData, p: { x: number; y: number }) =>
  Math.abs(p.x) <= map.bounds.w / 2 + MAP_MARGIN_M && Math.abs(p.y) <= map.bounds.h / 2 + MAP_MARGIN_M;

export type SpatialIndex = {
  cellM: number; cells: Map<string, Cell>; segs: Seg[]; map: MapData; roads: Map<string, Road>;
  /** Where the world ends, when it isn't the map's fixed bounds (the endless map: the squares loaded so far). */
  extent?: (p: Vec2) => boolean;
};

/** Can you be here? Inside the loaded world, or inside the drawn map when it has a fixed edge. */
export const insideWorld = (idx: SpatialIndex, p: Vec2) => (idx.extent ? idx.extent(p) : onMap(idx.map, p));

const key = (cx: number, cy: number) => `${cx},${cy}`;

function cellsFor(idx: SpatialIndex, x0: number, y0: number, x1: number, y1: number, fn: (c: Cell) => void) {
  const s = idx.cellM;
  for (let cx = Math.floor(x0 / s); cx <= Math.floor(x1 / s); cx++)
    for (let cy = Math.floor(y0 / s); cy <= Math.floor(y1 / s); cy++) {
      const k = key(cx, cy);
      let c = idx.cells.get(k);
      if (!c) idx.cells.set(k, (c = { segs: [], areas: [] }));
      fn(c);
    }
}

export function indexRoad(idx: SpatialIndex, r: Road): void {
  idx.roads.set(r.id, r);
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const seg: Seg = { a: r.pts[i], b: r.pts[i + 1], half: r.widthM / 2, roadId: r.id };
    idx.segs.push(seg);
    cellsFor(idx,
      Math.min(seg.a.x, seg.b.x) - seg.half, Math.min(seg.a.y, seg.b.y) - seg.half,
      Math.max(seg.a.x, seg.b.x) + seg.half, Math.max(seg.a.y, seg.b.y) + seg.half,
      c => c.segs.push(seg));
  }
}

export function indexArea(idx: SpatialIndex, a: Area): void {
  const xs = a.ring.map(p => p.x), ys = a.ring.map(p => p.y);
  cellsFor(idx, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), c => c.areas.push(a));
}

export function createSpatialIndex(map: MapData, cellM = 20): SpatialIndex {
  const idx: SpatialIndex = { cellM, cells: new Map(), segs: [], map, roads: new Map() };
  for (const r of map.roads) indexRoad(idx, r);
  for (const a of map.areas) indexArea(idx, a);
  return idx;
}

export function pointInRing(p: Vec2, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function closestOnSeg(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Half-width of the lane kept open where a street runs under a building. OSM maps archways and
 * covered passages that way; without this they'd be invisible walls splitting the street.
 */
export const PASSAGE_HALF_M = 1.5;

export function surfaceAt(idx: SpatialIndex, p: Vec2): Surface {
  const c = idx.cells.get(key(Math.floor(p.x / idx.cellM), Math.floor(p.y / idx.cellM)));
  if (!c) return 'offroad';
  let building = false, water = false;
  for (const a of c.areas) {
    if (!pointInRing(p, a.ring)) continue;
    if (a.kind === 'building') building = true;
    else if (a.kind === 'water') water = true;
  }
  let road = false, lane = false;
  for (const s of c.segs) {
    const d = dist(p, closestOnSeg(p, s.a, s.b));
    if (d <= s.half) road = true;
    if (d <= Math.min(PASSAGE_HALF_M, s.half)) { lane = true; break; }
  }
  // Buildings beat the road's edges (facades), but not its middle (passages).
  if (building) return lane ? 'road' : 'building';
  // Roads beat water: that's how bridges over canals and rivers stay drivable.
  if (road) return 'road';
  return water ? 'water' : 'offroad';
}

export function nearestRoadPoint(idx: SpatialIndex, p: Vec2): { p: Vec2; roadId: string; dist: number } {
  let best = { p: { x: NaN, y: NaN }, roadId: '', dist: Infinity };
  const consider = (segs: Seg[]) => {
    for (const s of segs) {
      const q = closestOnSeg(p, s.a, s.b);
      const d = dist(p, q);
      if (d < best.dist) best = { p: q, roadId: s.roadId, dist: d };
    }
  };
  // Search rings of cells outward; a hit within ring r is final once r*cell exceeds it.
  const cx = Math.floor(p.x / idx.cellM), cy = Math.floor(p.y / idx.cellM);
  for (let r = 0; r <= 5; r++) {
    for (let x = cx - r; x <= cx + r; x++)
      for (let y = cy - r; y <= cy + r; y++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
        const c = idx.cells.get(key(x, y));
        if (c) consider(c.segs);
      }
    if (best.dist <= r * idx.cellM) return best;
  }
  consider(idx.segs);
  if (!isFinite(best.dist)) throw new Error('map has no roads');
  return best;
}

/**
 * Closest point within maxDistM that is actually drivable. OSM road centrelines sometimes run
 * under building outlines, so the plain nearest road point can sit inside a building.
 */
export function nearestDrivablePoint(idx: SpatialIndex, p: Vec2, maxDistM: number): { p: Vec2; dist: number } | null {
  const r = Math.ceil(maxDistM / idx.cellM);
  const cx = Math.floor(p.x / idx.cellM), cy = Math.floor(p.y / idx.cellM);
  const seen = new Set<Seg>();
  let best: { p: Vec2; dist: number } | null = null;
  const tryPoint = (q: Vec2) => {
    const d = dist(p, q);
    if (d <= maxDistM && (!best || d < best.dist) && surfaceAt(idx, q) === 'road') best = { p: q, dist: d };
  };
  for (let x = cx - r; x <= cx + r; x++)
    for (let y = cy - r; y <= cy + r; y++)
      for (const s of idx.cells.get(key(x, y))?.segs ?? []) {
        if (seen.has(s)) continue;
        seen.add(s);
        const c = closestOnSeg(p, s.a, s.b);
        if (dist(p, c) > maxDistM) continue;
        tryPoint(c);
        const len = dist(s.a, s.b);
        for (let d = 0; d <= len; d += 2) tryPoint({ x: s.a.x + ((s.b.x - s.a.x) * d) / len, y: s.a.y + ((s.b.y - s.a.y) * d) / len });
      }
  return best;
}

/** The road under p (nearest segment whose width covers p) and that segment's unit direction. */
export function roadAt(idx: SpatialIndex, p: Vec2): { road: Road; dir: Vec2; /** The nearest point on its middle line. */ mid: Vec2 } | null {
  const c = idx.cells.get(key(Math.floor(p.x / idx.cellM), Math.floor(p.y / idx.cellM)));
  let best: Seg | null = null, bestD = Infinity;
  for (const s of c?.segs ?? []) {
    const d = dist(p, closestOnSeg(p, s.a, s.b));
    if (d <= s.half && d < bestD) { best = s; bestD = d; }
  }
  if (!best) return null;
  const len = dist(best.a, best.b) || 1;
  return { road: idx.roads.get(best.roadId)!, dir: { x: (best.b.x - best.a.x) / len, y: (best.b.y - best.a.y) / len }, mid: closestOnSeg(p, best.a, best.b) };
}

const NAME_NEAR_M = 15;

/** Name of the street at p, or of the closest named street within 15 m; null if none. */
export function streetNameAt(idx: SpatialIndex, p: Vec2): string | null {
  const on = roadAt(idx, p);
  if (on?.road.name) return on.road.name;
  const cx = Math.floor(p.x / idx.cellM), cy = Math.floor(p.y / idx.cellM);
  const r = Math.ceil(NAME_NEAR_M / idx.cellM);
  let name: string | null = null, bestD = NAME_NEAR_M;
  for (let x = cx - r; x <= cx + r; x++)
    for (let y = cy - r; y <= cy + r; y++)
      for (const s of idx.cells.get(key(x, y))?.segs ?? []) {
        const n = idx.roads.get(s.roadId)?.name;
        if (!n) continue;
        const d = dist(p, closestOnSeg(p, s.a, s.b)) - s.half;
        if (d <= bestD) { bestD = d; name = n; }
      }
  return name;
}
