import { makeProjection } from './project';
import type { AreaKind, BBox, MapData, PoiKind, Road, RoadClass, Vec2 } from './types';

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

export function parseOverpass(json: unknown, bbox: BBox): MapData {
  const center = { lat: (bbox.south + bbox.north) / 2, lon: (bbox.west + bbox.east) / 2 };
  const proj = makeProjection(center);
  const sw = proj.toLocal(bbox.south, bbox.west);
  const ne = proj.toLocal(bbox.north, bbox.east);
  const out: MapData = { center, bounds: { w: ne.x - sw.x, h: sw.y - ne.y }, roads: [], areas: [], pois: [] };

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
        out.roads.push(road);
      }
      continue;
    }
    const kind = areaKind(t);
    const ring = toRing(w.nodes);
    if (kind && ring) out.areas.push({ id: `w${w.id}`, kind, ring });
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
      out.areas.push({ id: `r${r.id}`, kind, ring });
      addAreaPoi(`r${r.id}`, t, ring);
    }
  }

  return out;
}
