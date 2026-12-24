import { surfaceAt, type SpatialIndex } from '../../map/spatial';
import type { MapData, Vec2 } from '../../map/types';
import { endsOfMap } from '../breakthrough';
import { roadsideSpot } from '../enemies';
import { distToSeg } from '../hull';
import { mainNetwork, roadGraph } from '../quests/roadGraph';
import { createRng } from '../rng';

/** Where a raid's outposts and headquarters stand: on the main streets, well apart, and each with a clear shot from one. */
type Place = { map: MapData; index: SpatialIndex };
/** `scale`: 1 when everything stands as far apart as it should; smaller when the streets had no room. */
export type RaidLayout = { start: Vec2; hq: Vec2; sites: Vec2[]; scale: number };
/** On a bigger map (Anywhere) the raid stays within this square round its middle. */
const FIELD_M = 1715;
/** Metres between two outposts, from your start, and from the headquarters. */
export const APART_M = 200, FROM_START_M = 150, FROM_HQ_M = 130;
/** You shoot from this near; closer than CLOSE_M you're about touching it. */
const SHOOT_M = 45, CLOSE_M = 10, TRIES = 300;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether something `r` wide at `p` can be hit from a main street with nothing in the way. */
export function clearShot(env: Place, p: Vec2, r: number): boolean {
  const g = roadGraph(env.map), main = mainNetwork(g);
  const solid = (q: Vec2) => { const t = surfaceAt(env.index, q); return t === 'building' || t === 'water'; };
  const clear = (from: Vec2) => {
    const m = dist(from, p);
    if (m > SHOOT_M || m < CLOSE_M) return false;
    for (let k = 0; k < m - r; k++) if (solid({ x: from.x + ((p.x - from.x) * k) / m, y: from.y + ((p.y - from.y) * k) / m })) return false;
    return true;
  };
  for (let i = 0; i < g.nodes.length; i++) {
    if (!main[i]) continue;
    const a = g.nodes[i];
    for (const { to, len } of g.adj[i]) {
      const b = g.nodes[to];
      if (to < i || distToSeg(p, a, b) > SHOOT_M) continue;
      for (let k = 0, n = Math.max(1, Math.ceil(len / 5)); k <= n; k++) if (clear({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })) return true;
    }
  }
  return false;
}

/** The start and the headquarters at two sides of the city, and `n` outposts (the distances shrink only if the streets have no room). */
export function raidLayout(env: Place, seed: number, n: number): RaidLayout {
  const rng = createRng(seed), g = roadGraph(env.map), main = mainNetwork(g), [start, hq] = endsOfMap(env.map, rng, FIELD_M);
  const nodes = g.nodes.filter((n, i) => main[i] && Math.max(Math.abs(n.x), Math.abs(n.y)) <= FIELD_M / 2);
  for (let k = 1; nodes.length; k *= 0.85) {
    const sites: Vec2[] = [];
    for (let t = 0; t < TRIES && sites.length < n; t++) {
      const p = roadsideSpot(env.map, rng, nodes[Math.floor(rng() * nodes.length)], 0, 30);
      if (!p || dist(p, start) < FROM_START_M * k || dist(p, hq) < FROM_HQ_M * k || sites.some(q => dist(p, q) < APART_M * k)) continue;
      if (clearShot(env, p, 4)) sites.push(p);
    }
    if (sites.length === n || k < 0.05) return { start, hq, sites, scale: k };
  }
  return { start, hq, sites: [], scale: 0 };
}

/** Whether a place's streets have room for a raid (tried a few ways). */
export const raidFits = (env: Place): boolean => [1, 2, 3].every(seed => { const l = raidLayout(env, seed, 4); return l.scale > 0.6 && l.sites.length === 4 && dist(l.start, l.hq) >= FIT_M; });
const FIT_M = 350;
