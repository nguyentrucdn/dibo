import { makeProjection } from './project';
import { MAP_MARGIN_M } from './spatial';
import type { Area, AreaKind, BBox, LatLon, MapData, MapTree, PoiKind, Road, RoadClass, Vec2 } from './types';

type Tags = Record<string, string>;
type OsmNode = { type: 'node'; id: number; lat: number; lon: number; tags?: Tags };
type OsmWay = { type: 'way'; id: number; nodes: number[]; tags?: Tags };
type OsmRel = { type: 'relation'; id: number; members: { type: string; ref: number; role: string }[]; tags?: Tags };

const ROAD_CLASS: Record<string, RoadClass> = {
  primary: 'major', secondary: 'major', trunk: 'major',
  primary_link: 'major', secondary_link: 'major', trunk_link: 'major',
  tertiary: 'minor', tertiary_link: 'minor', residential: 'minor', unclassified: 'minor', living_street: 'minor',
  service: 'alley', pedestrian: 'alley', alley: 'alley',
};
const ROAD_WIDTH: Record<RoadClass, number> = { major: 10, minor: 7, alley: 4 };

function areaKind(t: Tags): AreaKind | null {
  if (t.building) return 'building';
  if (t.natural === 'water' || t.water || t.waterway === 'riverbank') return 'water';
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') return 'park';
  return null;
}

const ROOF: Record<string, Area['roof']> = { flat: 'flat', gabled: 'gable', 'cross_gabled': 'gable', saltbox: 'gable', hipped: 'hip', 'half-hipped': 'hip', pyramidal: 'hip', 'hipped-and-gabled': 'hip', mansard: 'mansard', gambrel: 'mansard' };
/** What a building's tags say of its looks, for the 3D city. */
function looks(t: Tags): Partial<Area> {
  const n = Number.parseFloat(t['building:levels'] ?? ''), m = Number.parseFloat(t.height ?? ''), hex = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
  const floors = n > 0 ? Math.max(1, Math.round(n)) : m > 0 ? Math.max(1, Math.round(m / 3.2)) : undefined, roof = ROOF[t['roof:shape']], paint = hex(t['building:colour']), roofPaint = hex(t['roof:colour']);
  return { ...(floors && Number.isFinite(floors) ? { floors: Math.min(200, floors) } : {}), ...(m > 2 && m < 900 ? { tallM: Math.round(m * 10) / 10 } : {}), ...(roof ? { roof } : {}), ...(paint ? { paint } : {}), ...(roofPaint ? { roofPaint } : {}) };
}

/** Trees in a row stand about this far apart (m). */
const ROW_M = 8;
const treeKind = (t: Tags): Pick<MapTree, 'kind'> => {
  const name = `${t.genus ?? ''} ${t.species ?? ''} ${t.taxon ?? ''} ${t['genus:en'] ?? ''} ${t['species:en'] ?? ''}`.toLowerCase();
  if (/palm|phoenix|washingtonia|cocos|roystonea|trachycarpus|areca|arecaceae/.test(`${name} ${t.leaf_type ?? ''} ${t.type ?? ''}`)) return { kind: 'palm' };
  return t.leaf_type === 'needleleaved' || /pinus|picea|abies|cedrus|cupress|\bpine\b/.test(name) ? { kind: 'needle' } : {};
};

function poiKind(t: Tags): PoiKind | null {
  if (t.amenity === 'marketplace') return 'market';
  if (['restaurant', 'cafe', 'fast_food', 'bar', 'ice_cream'].includes(t.amenity)) return 'food';
  if (t.shop) return 'shop';
  if (t.tourism === 'attraction' || t.tourism === 'museum' || t.historic || t.amenity === 'place_of_worship') return 'landmark';
  if (t.amenity || t.tourism) return 'other';
  return null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Join way node-lists end-to-start into one closed ring; null if they don't close. */
function joinRing(parts: number[][]): number[] | null {
  if (parts.length === 0) return null;
  const rest = parts.slice(1).map(p => p.slice());
  const ring = parts[0].slice();
  while (rest.length) {
    const end = ring[ring.length - 1];
    const i = rest.findIndex(p => p[0] === end || p[p.length - 1] === end);
    if (i < 0) return null;
    const p = rest.splice(i, 1)[0];
    if (p[0] !== end) p.reverse();
    ring.push(...p.slice(1));
  }
  return ring.length >= 4 && ring[0] === ring[ring.length - 1] ? ring : null;
}

/** Areas are cut to the map plus this margin, so a 40 km river doesn't cost 12k vertices per lookup. */
export const AREA_CLIP_MARGIN_M = 100;
export type Rect = { x0: number; y0: number; x1: number; y1: number };

/** Sutherland–Hodgman clip of a ring to an axis-aligned rectangle. Returns [] if nothing is left. */
export function clipRing(ring: Vec2[], r: Rect): Vec2[] {
  const edges: [(p: Vec2) => boolean, (a: Vec2, b: Vec2) => Vec2][] = [
    [p => p.x >= r.x0, (a, b) => ({ x: r.x0, y: a.y + ((b.y - a.y) * (r.x0 - a.x)) / (b.x - a.x) })],
    [p => p.x <= r.x1, (a, b) => ({ x: r.x1, y: a.y + ((b.y - a.y) * (r.x1 - a.x)) / (b.x - a.x) })],
    [p => p.y >= r.y0, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y0 - a.y)) / (b.y - a.y), y: r.y0 })],
    [p => p.y <= r.y1, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y1 - a.y)) / (b.y - a.y), y: r.y1 })],
  ];
  let out = ring;
  for (const [inside, cross] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) { if (!inside(prev)) out.push(cross(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(cross(prev, cur));
    }
    if (!out.length) return [];
  }
  return out.length >= 3 ? out : [];
}

/** One segment cut to the rect (Liang–Barsky), or null if it lies outside. */
function clipSegment(a: Vec2, b: Vec2, r: Rect): [Vec2, Vec2] | null {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  const at = (t: number) => (t === 0 ? a : t === 1 ? b : { x: a.x + dx * t, y: a.y + dy * t });
  return [at(t0), at(t1)];
}

/**
 * Roads cut at the edge of the map (a long road would otherwise lead far off the downloaded area, where
 * nothing else is drawn). A road that leaves and comes back becomes several pieces: `w1`, `w1.1`, …
 */
export function clipRoads(roads: Road[], r: Rect): Road[] {
  const out: Road[] = [];
  for (const road of roads) {
    const pieces: Vec2[][] = [];
    let cur: Vec2[] | null = null;
    for (let i = 1; i < road.pts.length; i++) {
      const seg = clipSegment(road.pts[i - 1], road.pts[i], r);
      if (!seg) { cur = null; continue; }
      if (!cur || seg[0] !== road.pts[i - 1]) { cur = [seg[0]]; pieces.push(cur); }
      cur.push(seg[1]);
      if (seg[1] !== road.pts[i]) cur = null;
    }
    // A piece that only grazes a corner has no length to drive on.
    pieces.filter(pts => pts.some(p => p.x !== pts[0].x || p.y !== pts[0].y))
      .forEach((pts, k) => out.push({ ...road, id: k ? `${road.id}.${k}` : road.id, pts }));
  }
  return out;
}

export type ParseOpts = {
  /** Project around this point instead of the bbox centre (a square of a bigger map shares its frame). */
  center?: LatLon;
  /** Cut roads and areas exactly to this rect, and drop POIs outside it (instead of the usual margins). */
  clip?: Rect;
  /** Appended to every road id: the same street turns up in several squares, and road ids are keys. */
  idSuffix?: string;
};

export function parseOverpass(json: unknown, bbox: BBox, opts: ParseOpts = {}): MapData {
  const center = opts.center ?? { lat: (bbox.south + bbox.north) / 2, lon: (bbox.west + bbox.east) / 2 };
  const proj = makeProjection(center);
  const sw = proj.toLocal(bbox.south, bbox.west);
  const ne = proj.toLocal(bbox.north, bbox.east);
  const out: MapData = { center, bounds: { w: ne.x - sw.x, h: sw.y - ne.y }, roads: [], areas: [], pois: [] };
  const M = AREA_CLIP_MARGIN_M;
  const clipRect = opts.clip ?? { x0: sw.x - M, y0: ne.y - M, x1: ne.x + M, y1: sw.y + M };
  const pushArea = (id: string, kind: AreaKind, ring: Vec2[], t: Tags) => {
    const clipped = clipRing(ring, clipRect);
    if (clipped.length) out.areas.push({ id, kind, ring: clipped, ...(kind === 'building' ? looks(t) : {}) });
  };

  const elements = isObj(json) && Array.isArray(json.elements) ? json.elements.filter(isObj) : [];
  const nodes = new Map<number, OsmNode>();
  const ways = new Map<number, OsmWay>();
  const rels: OsmRel[] = [];
  for (const e of elements) {
    if (typeof e.id !== 'number') continue;
    if (e.type === 'node' && typeof e.lat === 'number' && typeof e.lon === 'number') nodes.set(e.id, e as OsmNode);
    else if (e.type === 'way' && Array.isArray(e.nodes)) ways.set(e.id, e as OsmWay);
    else if (e.type === 'relation' && Array.isArray(e.members)) rels.push(e as OsmRel);
  }

  const toPts = (ids: number[]): Vec2[] | null => {
    const pts: Vec2[] = [];
    for (const id of ids) {
      const n = nodes.get(id);
      if (!n) return null;
      pts.push(proj.toLocal(n.lat, n.lon));
    }
    return pts;
  };
  const toRing = (ids: number[]): Vec2[] | null => {
    if (ids.length < 4 || ids[0] !== ids[ids.length - 1]) return null;
    const pts = toPts(ids.slice(0, -1));
    return pts && pts.length >= 3 ? pts : null;
  };

  const addAreaPoi = (id: string, t: Tags, ring: Vec2[]) => {
    const kind = t.name ? poiKind(t) : null;
    if (!kind) return;
    const pos = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length };
    out.pois.push({ id, name: t.name, kind, pos, tags: t });
  };

  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t?.name) continue;
    const kind = poiKind(t);
    if (kind) out.pois.push({ id: `n${n.id}`, name: t.name, kind, pos: proj.toLocal(n.lat, n.lon), tags: t });
  }

  for (const w of ways.values()) {
    const t = w.tags ?? {};
    const cls = t.highway ? ROAD_CLASS[t.highway] : undefined;
    if (cls) {
      const pts = toPts(w.nodes);
      if (pts && pts.length >= 2) {
        const road: Road = { id: `w${w.id}`, cls, pts, widthM: ROAD_WIDTH[cls], roundabout: t.junction === 'roundabout' };
        if (t.name) road.name = t.name;
        if (t.bridge && t.bridge !== 'no') road.bridge = true;
        if (['yes', '1', 'true', '-1'].includes(t.oneway)) road.oneway = true;
        const lanes = Number.parseInt(t.lanes ?? '', 10); if (lanes > 0) road.lanes = Math.min(10, lanes);
        out.roads.push(road);
      }
      continue;
    }
    const kind = areaKind(t);
    const ring = toRing(w.nodes);
    if (kind && ring) pushArea(`w${w.id}`, kind, ring, t);
    if (ring) addAreaPoi(`w${w.id}`, t, ring);
  }

  for (const r of rels) {
    const t = r.tags ?? {};
    const kind = t.type === 'multipolygon' ? areaKind(t) : null;
    if (!kind) continue;
    const outers = r.members
      .filter(m => m.type === 'way' && m.role === 'outer')
      .map(m => ways.get(m.ref)?.nodes);
    if (outers.length === 0 || outers.some(o => !o)) continue;
    const ids = joinRing(outers as number[][]);
    const ring = ids && toRing(ids);
    if (ring) {
      pushArea(`r${r.id}`, kind, ring, t);
      addAreaPoi(`r${r.id}`, t, ring);
    }
  }

  const trees: MapTree[] = [];
  for (const n of nodes.values()) if (n.tags?.natural === 'tree') trees.push({ ...proj.toLocal(n.lat, n.lon), ...treeKind(n.tags) });
  for (const w of ways.values()) if (w.tags?.natural === 'tree_row') {
    const pts = toPts(w.nodes) ?? [], kind = treeKind(w.tags), one = new Set(w.nodes.filter(id => nodes.get(id)?.tags?.natural === 'tree')); if (one.size) continue;   // (its trees are on the map one by one)
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / ROW_M)); for (let j = i ? 1 : 0; j <= k; j++) trees.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k, ...kind }); }
  }

  // Roads end where the map stops being drawn (areas may reach a little further; nobody can drive there).
  const R = MAP_MARGIN_M;
  const edge = opts.clip ?? { x0: sw.x - R, y0: ne.y - R, x1: ne.x + R, y1: sw.y + R };
  out.roads = clipRoads(out.roads, edge);
  const here = trees.filter(t => t.x >= edge.x0 && t.x < edge.x1 && t.y >= edge.y0 && t.y < edge.y1); if (here.length) out.trees = here;
  if (opts.clip) {
    const c = opts.clip;
    out.pois = out.pois.filter(p => p.pos.x >= c.x0 && p.pos.x < c.x1 && p.pos.y >= c.y0 && p.pos.y < c.y1);
  }
  if (opts.idSuffix) for (const r of out.roads) r.id += opts.idSuffix;
  return out;
}
